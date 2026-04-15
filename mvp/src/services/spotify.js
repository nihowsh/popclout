// Spotify Web API service
// Uses client_credentials flow via Vite proxy
// Fetches: artist popularity, followers, TOP TRACKS, and NEW RELEASES
// Compares each track against the artist's average to detect trending songs

let accessToken = null;
let tokenExpiry = 0;

const cache = {};
const CACHE_TTL = 30 * 60 * 1000; // 30 minutes

function isFresh(entry) {
  return entry && Date.now() - entry.ts < CACHE_TTL;
}

/**
 * Get Spotify access token using client_credentials flow.
 */
async function getAccessToken() {
  if (accessToken && Date.now() < tokenExpiry) return accessToken;

  try {
    const res = await fetch('/api/spotify/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });

    if (!res.ok) {
      console.warn('[Spotify] Auth failed:', res.status);
      return null;
    }

    const data = await res.json();
    accessToken = data.access_token;
    tokenExpiry = Date.now() + (data.expires_in - 60) * 1000;
    return accessToken;
  } catch (err) {
    console.warn('[Spotify] Auth error:', err.message);
    return null;
  }
}

/**
 * Search for an artist by name and return their full data including top tracks.
 *
 * Returns:
 *   - followers, popularity, genres, spotifyId, image
 *   - topTracks: array of { name, popularity, albumName, releaseDate, isRecent }
 *   - latestRelease: { name, type, releaseDate, totalTracks, daysAgo }
 *   - contentPerformance: 0-1 score based on track performance vs average
 *   - isNewRelease: true if something dropped in last 14 days
 *   - avgTrackPopularity: average popularity across top tracks
 *   - trendingTrackCount: how many tracks are above average popularity
 */
export async function fetchArtistData(artistNameOrId) {
  if (isFresh(cache[artistNameOrId])) return cache[artistNameOrId].data;

  const token = await getAccessToken();
  if (!token) return null;

  try {
    let artist;
    const isSpotifyId = /^[0-9a-zA-Z]{22}$/.test(artistNameOrId);

    if (isSpotifyId) {
      const res = await fetch(`/spotify-api/v1/artists/${artistNameOrId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return null;
      artist = await res.json();
      if (!artist?.id) return null;
    } else {
      const searchRes = await fetch(
        `/spotify-api/v1/search?q=${encodeURIComponent(artistNameOrId)}&type=artist&limit=1`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!searchRes.ok) return null;
      const searchData = await searchRes.json();
      artist = searchData.artists?.items?.[0];
      if (!artist) return null;
    }

    const artistId = artist.id;

    // Step 2: Fetch top tracks and latest albums in parallel
    const [topTracksRes, albumsRes] = await Promise.all([
      fetch(`/spotify-api/v1/artists/${artistId}/top-tracks?market=US`, {
        headers: { Authorization: `Bearer ${token}` },
      }),
      fetch(`/spotify-api/v1/artists/${artistId}/albums?include_groups=single,album&limit=5&market=US`, {
        headers: { Authorization: `Bearer ${token}` },
      }),
    ]);

    // Parse top tracks
    let topTracks = [];
    let avgTrackPopularity = 0;
    let trendingTrackCount = 0;
    let bestTrack = null;

    if (topTracksRes.ok) {
      const topTracksData = await topTracksRes.json();
      const tracks = topTracksData.tracks || [];

      const totalPop = tracks.reduce((sum, t) => sum + (t.popularity || 0), 0);
      avgTrackPopularity = tracks.length > 0 ? totalPop / tracks.length : 0;

      topTracks = tracks.slice(0, 10).map((t) => {
        const releaseDate = t.album?.release_date || '';
        const daysAgo = releaseDate ? Math.floor((Date.now() - new Date(releaseDate).getTime()) / (1000 * 60 * 60 * 24)) : 999;
        const isRecent = daysAgo <= 30;
        const isTrending = t.popularity > avgTrackPopularity;
        if (isTrending) trendingTrackCount++;

        const track = {
          name: t.name,
          popularity: t.popularity,
          albumName: t.album?.name || '',
          releaseDate,
          daysAgo,
          isRecent,
          isTrending,
          performanceRatio: avgTrackPopularity > 0 ? t.popularity / avgTrackPopularity : 1,
        };

        if (!bestTrack || t.popularity > bestTrack.popularity) {
          bestTrack = track;
        }

        return track;
      });
    }

    // Parse latest releases
    let latestRelease = null;
    let isNewRelease = false;

    if (albumsRes.ok) {
      const albumsData = await albumsRes.json();
      const albums = albumsData.items || [];

      if (albums.length > 0) {
        const latest = albums[0]; // already sorted by release_date desc
        const releaseDate = latest.release_date || '';
        const daysAgo = releaseDate ? Math.floor((Date.now() - new Date(releaseDate).getTime()) / (1000 * 60 * 60 * 24)) : 999;

        latestRelease = {
          name: latest.name,
          type: latest.album_type, // 'album' or 'single'
          releaseDate,
          totalTracks: latest.total_tracks,
          daysAgo,
          image: latest.images?.[0]?.url || null,
        };

        isNewRelease = daysAgo <= 14; // dropped in last 2 weeks
      }
    }

    const popPerf = Math.min((artist.popularity || avgTrackPopularity || 0) / 90, 1);
    const trendPerf = topTracks.length > 0 ? trendingTrackCount / topTracks.length : 0;
    const releasePerf = isNewRelease ? 1.0 : latestRelease ? Math.max(0, 1 - (latestRelease.daysAgo / 90)) : 0;
    const bestPerf = bestTrack ? Math.min(bestTrack.performanceRatio / 1.5, 1) : 0;

    const contentPerformance = popPerf * 0.25 + trendPerf * 0.25 + releasePerf * 0.30 + bestPerf * 0.20;

    const entry = {
      followers: artist.followers?.total || 0,
      popularity: artist.popularity || 0,
      genres: artist.genres,
      spotifyId: artistId,
      image: artist.images?.[0]?.url,
      // NEW: per-content data
      topTracks,
      avgTrackPopularity,
      trendingTrackCount,
      bestTrack,
      latestRelease,
      isNewRelease,
      contentPerformance,
    };

    cache[artistNameOrId] = { data: entry, ts: Date.now() };
    return entry;
  } catch (err) {
    console.warn('[Spotify] fetch failed:', err.message);
    return null;
  }
}

/**
 * Batch fetch Spotify data for all creators with spotify apiIds.
 * Returns Map<creatorId, { followers, popularity, topTracks, contentPerformance, ... }>
 */
export async function fetchAllSpotifyData(creators) {
  const spotifyCreators = creators.filter((c) => c.apiIds?.spotify);
  if (!spotifyCreators.length) return new Map();

  const result = new Map();
  for (const c of spotifyCreators) {
    const data = await fetchArtistData(c.apiIds.spotify);
    if (data) result.set(c.id, data);
  }
  return result;
}
