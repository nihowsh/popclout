// Instagram Data Service
//
// REALITY CHECK: Instagram has no free public API.
// - i.instagram.com internal API → blocked (returns 401/403)
// - www.instagram.com public pages → redirects to login
// - Official Graph API → requires Facebook app review + user token
//
// Instagram follower data comes from the seed data in creators.js.
// This service exists so dataSync.js can import it without breaking,
// but it returns null for all fetches (seed data is the source of truth).
//
// To get LIVE Instagram data, you'd need:
//   1. Official Instagram Graph API (requires Facebook Business account)
//   2. Or a paid third-party service (Social Blade API, etc.)

/**
 * Fetch Instagram profile — currently returns null (no working free API).
 * Seed data in creators.js is the source of truth for Instagram numbers.
 */
export async function fetchInstagramProfile(username) {
  // No working free Instagram API exists.
  // Seed data in creators.js provides the baseline numbers.
  return null;
}

/**
 * Batch fetch — returns empty map (seed data is used instead).
 */
export async function fetchAllInstagramData(creators) {
  return new Map();
}
