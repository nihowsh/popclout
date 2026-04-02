// Twitch Helix API service
// Uses client_credentials flow via Vite proxy (dev) or Supabase Edge Function (prod)
// Fetches streamer profile, view counts, and live status
// NOTE: Twitch removed the followers endpoint for client credentials in 2023,
// so we track view_count and live viewer_count instead (better for price impact anyway)

let accessToken = null;
let tokenExpiry = 0;

const cache = {};
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes (Twitch data changes fast during streams)

function isFresh(entry) {
  return entry && Date.now() - entry.ts < CACHE_TTL;
}

/**
 * Get Twitch app access token using client_credentials flow.
 * Dev: Uses Vite proxy → id.twitch.tv
 * Prod: Should use Supabase Edge Function
 */
async function getAccessToken() {
  if (accessToken && Date.now() < tokenExpiry) return accessToken;

  try {
    const res = await fetch('/api/twitch/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });

    if (!res.ok) {
      console.warn('[Twitch] Auth failed:', res.status);
      return null;
    }

    const data = await res.json();
    accessToken = data.access_token;
    tokenExpiry = Date.now() + (data.expires_in - 60) * 1000;
    return accessToken;
  } catch (err) {
    console.warn('[Twitch] Auth error:', err.message);
    return null;
  }
}

/**
 * Fetch Twitch user profile by login username.
 * Returns { id, displayName, viewCount, broadcasterType, profileImage, description }
 */
async function fetchUserProfile(username) {
  const token = await getAccessToken();
  if (!token) return null;

  try {
    const res = await fetch(
      `/twitch-api/helix/users?login=${encodeURIComponent(username)}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          'Client-Id': 'proxy', // Vite proxy replaces this with the real client ID
        },
      }
    );

    if (!res.ok) return null;
    const data = await res.json();
    const user = data.data?.[0];
    if (!user) return null;

    return {
      id: user.id,
      displayName: user.display_name,
      viewCount: parseInt(user.view_count, 10) || 0,
      broadcasterType: user.broadcaster_type,
      profileImage: user.profile_image_url,
      description: user.description,
    };
  } catch (err) {
    console.warn('[Twitch] User fetch failed:', err.message);
    return null;
  }
}

/**
 * Check if a streamer is currently live.
 * Returns { isLive, viewerCount, gameName, streamTitle, startedAt } or null on error.
 */
async function fetchStreamStatus(username) {
  const token = await getAccessToken();
  if (!token) return null;

  try {
    const res = await fetch(
      `/twitch-api/helix/streams?user_login=${encodeURIComponent(username)}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          'Client-Id': 'proxy',
        },
      }
    );

    if (!res.ok) return null;
    const data = await res.json();
    const stream = data.data?.[0];

    if (stream) {
      return {
        isLive: true,
        viewerCount: stream.viewer_count || 0,
        gameName: stream.game_name || '',
        streamTitle: stream.title || '',
        startedAt: stream.started_at,
      };
    }

    return { isLive: false, viewerCount: 0, gameName: '', streamTitle: '', startedAt: null };
  } catch (err) {
    console.warn('[Twitch] Stream status fetch failed:', err.message);
    return null;
  }
}

/**
 * Fetch combined Twitch data for a single user.
 * Returns { displayName, viewCount, broadcasterType, profileImage, isLive, viewerCount, gameName, streamTitle }
 */
export async function fetchTwitchUser(username) {
  if (isFresh(cache[username])) return cache[username].data;

  const [profile, stream] = await Promise.all([
    fetchUserProfile(username),
    fetchStreamStatus(username),
  ]);

  if (!profile) return null;

  const entry = {
    displayName: profile.displayName,
    viewCount: profile.viewCount,
    broadcasterType: profile.broadcasterType,
    profileImage: profile.profileImage,
    isLive: stream?.isLive || false,
    viewerCount: stream?.viewerCount || 0,
    gameName: stream?.gameName || '',
    streamTitle: stream?.streamTitle || '',
  };

  cache[username] = { data: entry, ts: Date.now() };
  return entry;
}

/**
 * Batch fetch Twitch data for all creators with twitch apiIds.
 * Returns Map<creatorId, twitchData>
 */
export async function fetchAllTwitchData(creators) {
  const twitchCreators = creators.filter((c) => c.apiIds?.twitch);
  if (!twitchCreators.length) return new Map();

  const result = new Map();
  for (const c of twitchCreators) {
    const data = await fetchTwitchUser(c.apiIds.twitch);
    if (data) result.set(c.id, data);
  }
  return result;
}
