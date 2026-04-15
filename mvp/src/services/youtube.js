// YouTube Data API v3 service
// Fetches real subscriber counts, view counts, and PER-VIDEO performance
// Compares each video against the channel's average to detect viral outliers

const API_KEY = import.meta.env.VITE_YOUTUBE_API_KEY;
const BASE = 'https://www.googleapis.com/youtube/v3';

// Cache to avoid hammering the API (10K units/day free quota)
const cache = { channels: {}, videos: {} };
const CACHE_TTL = 15 * 60 * 1000; // 15 minutes

function isFresh(entry) {
  return entry && Date.now() - entry.ts < CACHE_TTL;
}

/**
 * Fetch channel statistics for one or more channel IDs.
 * Returns { [channelId]: { subscribers, totalViews, videoCount, title } }
 */
export async function fetchChannelStats(channelIds) {
  if (!API_KEY || !channelIds.length) return {};

  const needed = channelIds.filter((id) => !isFresh(cache.channels[id]));
  const cached = {};
  channelIds.forEach((id) => {
    if (isFresh(cache.channels[id])) cached[id] = cache.channels[id].data;
  });

  if (!needed.length) return cached;

  try {
    const batches = [];
    for (let i = 0; i < needed.length; i += 50) {
      batches.push(needed.slice(i, i + 50));
    }

    const results = { ...cached };

    for (const batch of batches) {
      const url = `${BASE}/channels?part=statistics,snippet&id=${batch.join(',')}&key=${API_KEY}`;
      const res = await fetch(url);
      if (!res.ok) {
        console.warn('[YouTube] API error:', res.status);
        continue;
      }
      const data = await res.json();

      for (const item of data.items || []) {
        const stats = item.statistics;
        const entry = {
          subscribers: parseInt(stats.subscriberCount, 10) || 0,
          totalViews: parseInt(stats.viewCount, 10) || 0,
          videoCount: parseInt(stats.videoCount, 10) || 0,
          title: item.snippet.title,
        };
        results[item.id] = entry;
        cache.channels[item.id] = { data: entry, ts: Date.now() };
      }
    }

    return results;
  } catch (err) {
    console.warn('[YouTube] fetch failed:', err.message);
    return cached;
  }
}

/**
 * Fetch recent videos for a channel with FULL per-video stats.
 * Returns individual video performance + comparison to channel average.
 *
 * Each video gets:
 *   - views, likes, comments
 *   - performanceRatio: thisVideoViews / channelAvgViews (>2 = viral, >5 = mega-viral)
 *   - sentimentScore: likeRatio as quality proxy (likes / (likes + dislikes proxy))
 *   - engagementRate: (likes + comments) / views * 100
 *
 * Also returns aggregate:
 *   - avgViews, avgLikes, avgComments, engagementRate
 *   - contentVelocity: uploads per week (frequency signal)
 *   - viralCount: how many of last 5 videos are >2x average
 *   - bestVideo: the top performing video
 *   - contentPerformance: 0-1 score summarizing recent content quality
 */
export async function fetchChannelEngagement(channelId) {
  if (!API_KEY || !channelId) return null;

  const cacheKey = `eng_${channelId}`;
  if (isFresh(cache.videos[cacheKey])) return cache.videos[cacheKey].data;

  try {
    // Step 1: Get latest 10 videos (more data for better averages)
    const searchUrl = `${BASE}/search?part=id,snippet&channelId=${channelId}&order=date&type=video&maxResults=10&key=${API_KEY}`;
    const searchRes = await fetch(searchUrl);
    if (!searchRes.ok) return null;
    const searchData = await searchRes.json();

    const videoItems = (searchData.items || []).filter((i) => i.id?.videoId);
    const videoIds = videoItems.map((i) => i.id.videoId);
    if (!videoIds.length) return null;

    // Step 2: Get video statistics
    const statsUrl = `${BASE}/videos?part=statistics,contentDetails&id=${videoIds.join(',')}&key=${API_KEY}`;
    const statsRes = await fetch(statsUrl);
    if (!statsRes.ok) return null;
    const statsData = await statsRes.json();

    // Build per-video data
    const videos = [];
    let totalViews = 0, totalLikes = 0, totalComments = 0;

    for (let i = 0; i < (statsData.items || []).length; i++) {
      const v = statsData.items[i];
      const snippet = videoItems.find((vi) => vi.id.videoId === v.id)?.snippet || {};
      const views = parseInt(v.statistics.viewCount, 10) || 0;
      const likes = parseInt(v.statistics.likeCount, 10) || 0;
      const comments = parseInt(v.statistics.commentCount, 10) || 0;

      totalViews += views;
      totalLikes += likes;
      totalComments += comments;

      videos.push({
        id: v.id,
        title: snippet.title || '',
        publishedAt: snippet.publishedAt || '',
        views,
        likes,
        comments,
        engagementRate: views > 0 ? ((likes + comments) / views) * 100 : 0,
        // Like ratio as sentiment proxy (high = positive reception)
        sentimentScore: likes > 0 ? likes / (likes + Math.max(comments * 0.1, 1)) : 0,
      });
    }

    const count = videos.length || 1;
    const avgViews = totalViews / count;
    const avgLikes = totalLikes / count;
    const avgComments = totalComments / count;
    const engagementRate = avgViews > 0 ? ((avgLikes + avgComments) / avgViews) * 100 : 0;

    // Compute per-video performance ratio (compared to channel average)
    let viralCount = 0;
    let bestVideo = null;
    let bestRatio = 0;

    for (const v of videos) {
      v.performanceRatio = avgViews > 0 ? v.views / avgViews : 1;
      if (v.performanceRatio > 2.0) viralCount++;
      if (v.performanceRatio > bestRatio) {
        bestRatio = v.performanceRatio;
        bestVideo = v;
      }
    }

    // Content velocity: uploads per week based on date spread
    let contentVelocity = 0;
    if (videos.length >= 2) {
      const newest = new Date(videos[0].publishedAt);
      const oldest = new Date(videos[videos.length - 1].publishedAt);
      const daySpan = Math.max(1, (newest - oldest) / (1000 * 60 * 60 * 24));
      contentVelocity = (videos.length / daySpan) * 7; // videos per week
    }

    // Content Performance Score (0-1)
    // Factors: recent videos vs average, engagement rate, viral count, upload frequency
    const recentVsAvg = videos.length >= 2
      ? (videos[0].views + (videos[1]?.views || 0)) / 2 / Math.max(avgViews, 1)
      : 1;
    const recentPerf = Math.min(recentVsAvg / 3, 1); // 3x average = 1.0
    const engPerf = Math.min(engagementRate / 8, 1);  // 8% engagement = 1.0
    const viralPerf = Math.min(viralCount / 3, 1);     // 3 viral videos = 1.0
    const velPerf = Math.min(contentVelocity / 5, 1);  // 5 videos/week = 1.0

    const contentPerformance = recentPerf * 0.40 + engPerf * 0.25 + viralPerf * 0.20 + velPerf * 0.15;

    const entry = {
      avgViews,
      avgLikes,
      avgComments,
      engagementRate,
      recentVideoCount: count,
      // NEW: per-video data
      videos: videos.slice(0, 5), // top 5 most recent
      viralCount,
      bestVideo,
      contentVelocity,
      contentPerformance, // 0-1 score
    };

    cache.videos[cacheKey] = { data: entry, ts: Date.now() };
    return entry;
  } catch (err) {
    console.warn('[YouTube] engagement fetch failed:', err.message);
    return null;
  }
}

/**
 * Fetch a single channel's stats by @handle (e.g., "@KrsnaOfficial").
 * Returns { subscribers, totalViews, videoCount, title, resolvedChannelId }
 */
export async function fetchChannelByHandle(handle) {
  if (!API_KEY || !handle) return null;
  const cleanHandle = handle.replace(/^@/, '');
  const cacheKey = `handle_${cleanHandle}`;
  if (isFresh(cache.channels[cacheKey])) return cache.channels[cacheKey].data;

  try {
    const url = `${BASE}/channels?part=statistics,snippet&forHandle=${encodeURIComponent(cleanHandle)}&key=${API_KEY}`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = await res.json();
    const item = data.items?.[0];
    if (!item) return null;

    const entry = {
      subscribers: parseInt(item.statistics.subscriberCount, 10) || 0,
      totalViews: parseInt(item.statistics.viewCount, 10) || 0,
      videoCount: parseInt(item.statistics.videoCount, 10) || 0,
      title: item.snippet.title,
      resolvedChannelId: item.id,
    };
    cache.channels[cacheKey] = { data: entry, ts: Date.now() };
    cache.channels[item.id] = { data: entry, ts: Date.now() };
    return entry;
  } catch (err) {
    console.warn('[YouTube] Handle fetch failed:', err.message);
    return null;
  }
}

/**
 * Batch fetch all YouTube data for an array of creators.
 * Supports both channel IDs (UCxxx) and @handles.
 * Returns Map<creatorId, { subscribers, totalViews, engagement, videos, contentPerformance, ... }>
 */
export async function fetchAllYouTubeData(creators) {
  const ytCreators = creators.filter((c) => c.apiIds?.youtube);
  if (!ytCreators.length) return new Map();

  const idCreators = ytCreators.filter((c) => c.apiIds.youtube.startsWith('UC'));
  const handleCreators = ytCreators.filter((c) => !c.apiIds.youtube.startsWith('UC'));

  const channelIds = idCreators.map((c) => c.apiIds.youtube);
  const channelStats = await fetchChannelStats(channelIds);

  const handleToChannelId = {};
  for (const c of handleCreators) {
    const handleData = await fetchChannelByHandle(c.apiIds.youtube);
    if (handleData) {
      channelStats[c.apiIds.youtube] = handleData;
      handleToChannelId[c.apiIds.youtube] = handleData.resolvedChannelId;
    }
  }

  const engagementData = {};
  for (const c of ytCreators) {
    const chId = handleToChannelId[c.apiIds.youtube] || c.apiIds.youtube;
    if (chId.startsWith('UC') || handleToChannelId[c.apiIds.youtube]) {
      const resolvedId = handleToChannelId[c.apiIds.youtube] || chId;
      engagementData[c.apiIds.youtube] = await fetchChannelEngagement(resolvedId);
    }
  }

  const result = new Map();
  for (const c of ytCreators) {
    const key = c.apiIds.youtube;
    const stats = channelStats[key];
    const eng = engagementData[key];
    if (stats) {
      result.set(c.id, {
        subscribers: stats.subscribers,
        totalViews: stats.totalViews,
        videoCount: stats.videoCount,
        engagement: eng?.engagementRate || null,
        avgViews: eng?.avgViews || null,
        videos: eng?.videos || [],
        viralCount: eng?.viralCount || 0,
        bestVideo: eng?.bestVideo || null,
        contentVelocity: eng?.contentVelocity || 0,
        contentPerformance: eng?.contentPerformance || 0,
      });
    }
  }

  return result;
}
