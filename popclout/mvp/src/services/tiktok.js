// TikTok Data Service
// Uses tikwm.com API (free, no key required)
// Fetches: profile stats + PER-VIDEO performance
// Compares each video to creator's average to detect viral clips

const USER_BASE = 'https://tikwm.com/api/user/info';
const POSTS_BASE = 'https://tikwm.com/api/user/posts';

const cache = {};
const CACHE_TTL = 15 * 60 * 1000; // 15 minutes

function isFresh(entry) {
  return entry && Date.now() - entry.ts < CACHE_TTL;
}

/**
 * Fetch TikTok user stats + recent videos.
 *
 * Returns:
 *   - followers, likes, videoCount (profile-level)
 *   - videos: array of { id, title, views, likes, comments, shares, performanceRatio }
 *   - avgVideoViews, avgVideoLikes
 *   - viralCount: videos with >2x average views
 *   - bestVideo: top performing video
 *   - contentPerformance: 0-1 score
 */
export async function fetchTikTokUser(username) {
  if (!username) return null;

  const clean = username.replace('@', '');
  if (isFresh(cache[clean])) return cache[clean].data;

  try {
    // Step 1: Fetch profile info
    const profileRes = await fetch(`${USER_BASE}?unique_id=${encodeURIComponent(clean)}`);
    if (!profileRes.ok) {
      console.warn('[TikTok] Profile API error:', profileRes.status);
      return null;
    }

    const profileJson = await profileRes.json();
    if (profileJson.code !== 0 || !profileJson.data) {
      console.warn('[TikTok] Bad profile response:', profileJson.msg);
      return null;
    }

    const { stats, user } = profileJson.data;

    // Step 2: Fetch recent posts
    let videos = [];
    let avgVideoViews = 0;
    let avgVideoLikes = 0;
    let viralCount = 0;
    let bestVideo = null;
    let contentPerformance = 0;

    try {
      const postsRes = await fetch(`${POSTS_BASE}?unique_id=${encodeURIComponent(clean)}&count=10`);
      if (postsRes.ok) {
        const postsJson = await postsRes.json();
        if (postsJson.code === 0 && postsJson.data?.videos) {
          const rawVideos = postsJson.data.videos;

          let totalViews = 0, totalLikes = 0;
          for (const v of rawVideos) {
            totalViews += v.play_count || 0;
            totalLikes += v.digg_count || 0;
          }
          avgVideoViews = rawVideos.length > 0 ? totalViews / rawVideos.length : 0;
          avgVideoLikes = rawVideos.length > 0 ? totalLikes / rawVideos.length : 0;

          let bestRatio = 0;
          videos = rawVideos.slice(0, 10).map((v) => {
            const views = v.play_count || 0;
            const likes = v.digg_count || 0;
            const comments = v.comment_count || 0;
            const shares = v.share_count || 0;

            const performanceRatio = avgVideoViews > 0 ? views / avgVideoViews : 1;
            if (performanceRatio > 2.0) viralCount++;

            const video = {
              id: v.video_id || v.id,
              title: (v.title || '').slice(0, 100),
              views,
              likes,
              comments,
              shares,
              createTime: v.create_time ? new Date(v.create_time * 1000).toISOString() : '',
              engagementRate: views > 0 ? ((likes + comments + shares) / views) * 100 : 0,
              performanceRatio,
              // Sentiment proxy: like-to-view ratio (TikTok has high engagement norms)
              sentimentScore: views > 0 ? Math.min(1, (likes / views) * 5) : 0,
            };

            if (performanceRatio > bestRatio) {
              bestRatio = performanceRatio;
              bestVideo = video;
            }

            return video;
          });

          // Content Performance Score (0-1)
          // Recent videos vs average, engagement, viral count
          const recentVsAvg = videos.length >= 2
            ? ((videos[0]?.views || 0) + (videos[1]?.views || 0)) / 2 / Math.max(avgVideoViews, 1)
            : 1;
          const recentPerf = Math.min(recentVsAvg / 3, 1);
          const avgEngRate = videos.reduce((s, v) => s + v.engagementRate, 0) / Math.max(videos.length, 1);
          const engPerf = Math.min(avgEngRate / 10, 1); // 10% engagement = max
          const viralPerf = Math.min(viralCount / 3, 1);

          contentPerformance = recentPerf * 0.45 + engPerf * 0.30 + viralPerf * 0.25;
        }
      }
    } catch (postsErr) {
      console.warn('[TikTok] Posts fetch failed:', postsErr.message);
      // Continue with profile-only data
    }

    const entry = {
      followers: stats.followerCount || 0,
      likes: stats.heartCount || 0,
      videoCount: stats.videoCount || 0,
      following: stats.followingCount || 0,
      nickname: user.nickname,
      avatar: user.avatarLarger || user.avatarMedium,
      verified: user.verified || false,
      // NEW: per-video data
      videos,
      avgVideoViews,
      avgVideoLikes,
      viralCount,
      bestVideo,
      contentPerformance,
    };

    cache[clean] = { data: entry, ts: Date.now() };
    return entry;
  } catch (err) {
    console.warn('[TikTok] fetch failed:', err.message);
    return null;
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Batch fetch TikTok data for all creators with tiktok apiIds.
 * Rate limited to 1 request/second.
 * Returns Map<creatorId, { followers, likes, videos, contentPerformance, ... }>
 */
export async function fetchAllTikTokData(creators) {
  const ttCreators = creators.filter((c) => c.apiIds?.tiktok);
  if (!ttCreators.length) return new Map();

  const result = new Map();

  for (let i = 0; i < ttCreators.length; i++) {
    const c = ttCreators[i];
    const data = await fetchTikTokUser(c.apiIds.tiktok);
    if (data) result.set(c.id, data);
    if (i < ttCreators.length - 1) await sleep(1100);
  }

  return result;
}
