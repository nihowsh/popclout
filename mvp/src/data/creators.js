// Popclout — Universal Attention Market
// Asset types: creator | actor | athlete
// Base prices 10-48 PC (Popclout Coins) scaled by hype/popularity
// Events: temporary price impacts from real-world happenings

// ── ASSET TYPES ──────────────────────────────────────────────────────────────
// Each type behaves differently:
//   creator  → content-driven, frequent updates, steady engagement
//   actor    → event-driven, spikes on releases/trailers, long flat periods
//   athlete  → performance-driven, volatile during matches, stable off-season

export const ASSET_TYPES = {
  creator: {
    label: 'Creator',
    icon: 'videocam',
    color: 'text-pink-400',
    bgColor: 'bg-pink-500/10',
    // How much each signal matters for this type
    weights: { social: 0.35, engagement: 0.30, growth: 0.20, events: 0.15 },
    // Price behavior
    volatilityScale: 1.0,    // normal volatility
    meanReversionSpeed: 0.02, // normal snap-back
    trendPersistence: 0.7,    // trends continue moderately
  },
  actor: {
    label: 'Actor',
    icon: 'movie',
    color: 'text-amber-400',
    bgColor: 'bg-amber-500/10',
    weights: { social: 0.20, engagement: 0.15, growth: 0.10, events: 0.55 },
    volatilityScale: 0.5,     // mostly flat
    meanReversionSpeed: 0.01, // slow snap-back (stays elevated after release)
    trendPersistence: 0.9,    // hype lingers
    // Events matter 55% — a movie release IS the price
  },
  athlete: {
    label: 'Athlete',
    icon: 'sports_cricket',
    color: 'text-emerald-400',
    bgColor: 'bg-emerald-500/10',
    weights: { social: 0.15, engagement: 0.15, growth: 0.20, events: 0.50 },
    volatilityScale: 1.5,     // very volatile during events
    meanReversionSpeed: 0.03, // fast snap-back after matches
    trendPersistence: 0.5,    // performance streaks matter but fade
  },
};

// ── EVENT TYPES ──────────────────────────────────────────────────────────────
// Events are temporary boosts/drops that decay over time.
// Each event has: type, impact (% price change), duration (ticks), decay curve

export const EVENT_TYPES = {
  // Creator events
  viral_video:     { label: 'Viral Video',        impact: 0.12, duration: 40, icon: 'trending_up' },
  collab:          { label: 'Major Collab',        impact: 0.08, duration: 30, icon: 'group' },
  milestone:       { label: 'Follower Milestone',  impact: 0.06, duration: 20, icon: 'celebration' },
  brand_deal:      { label: 'Brand Deal',          impact: 0.05, duration: 25, icon: 'handshake' },

  // Actor events
  movie_release:   { label: 'Movie Release',       impact: 0.25, duration: 60, icon: 'movie' },
  trailer_drop:    { label: 'Trailer Drop',        impact: 0.15, duration: 40, icon: 'play_circle' },
  award_nomination:{ label: 'Award Nomination',    impact: 0.10, duration: 35, icon: 'emoji_events' },
  award_win:       { label: 'Award Win',           impact: 0.20, duration: 50, icon: 'workspace_premium' },
  box_office_hit:  { label: 'Box Office Hit',      impact: 0.18, duration: 45, icon: 'local_fire_department' },
  box_office_flop: { label: 'Box Office Flop',     impact: -0.20, duration: 40, icon: 'trending_down' },
  interview_viral: { label: 'Viral Interview',     impact: 0.10, duration: 30, icon: 'mic' },

  // Athlete events
  century:         { label: 'Century Scored',       impact: 0.20, duration: 30, icon: 'sports_cricket' },
  high_score:      { label: 'High Team Score',      impact: 0.18, duration: 25, icon: 'sports_cricket' },
  match_win:       { label: 'Match Win',            impact: 0.10, duration: 20, icon: 'emoji_events' },
  match_loss:      { label: 'Match Loss',           impact: -0.08, duration: 20, icon: 'sentiment_dissatisfied' },
  tournament_start:{ label: 'Tournament Begins',    impact: 0.12, duration: 80, icon: 'stadium' },
  injury:          { label: 'Injury Report',        impact: -0.18, duration: 60, icon: 'healing' },
  record_broken:   { label: 'Record Broken',        impact: 0.25, duration: 40, icon: 'military_tech' },
  bad_form:        { label: 'Poor Form',            impact: -0.12, duration: 40, icon: 'trending_down' },
  comeback:        { label: 'Comeback Performance', impact: 0.15, duration: 30, icon: 'rocket_launch' },
};

// ── CREATORS + ACTORS + ATHLETES ─────────────────────────────────────────────

export const CREATORS = [
  // ═══════════════════════════════════════════════════════════════════════════
  // CREATORS (content-driven)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'mrbeast',
    name: 'MrBeast',
    handle: '@MrBeast',
    assetType: 'creator',
    avatar: 'https://unavatar.io/youtube/@MrBeast',
    bannerUrl: 'https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?w=1400&h=400&fit=crop&q=80',
    bannerGradient: 'from-blue-600 via-cyan-500 to-green-400',
    category: 'Entertainment',
    apiIds: { youtube: 'UCX6OQ3DkcsbYNE6H8uQQuVA', tiktok: 'mrbeast', instagram: 'mrbeast' },
    platforms: {
      youtube: { followers: 345_000_000, engagement: 4.2 },
      instagram: { followers: 48_000_000, engagement: 3.1 },
    },
    totalFollowers: 393_000_000,
    basePrice: 48.00,
    growthRate: 0.025,
    description: 'Philanthropist & content king. Extreme challenges, massive giveaways.',
    sparkline: [40, 41, 42, 42, 43, 44, 44, 45, 46, 46, 47, 47, 48],
    verified: true,
    activeEvents: [],
  },
  {
    id: 'carryminati',
    name: 'CarryMinati',
    handle: '@CarryMinati',
    assetType: 'creator',
    avatar: 'https://unavatar.io/youtube/@CarryMinati',
    bannerUrl: 'https://images.unsplash.com/photo-1542751371-adc38448a05e?w=1400&h=400&fit=crop&q=80',
    bannerGradient: 'from-red-600 via-orange-500 to-yellow-400',
    category: 'Comedy/Roast',
    apiIds: { youtube: 'UCj22tfcQrWG7EMEKS0qLeEg', instagram: 'carryyminati', tiktok: 'carryminati' },
    platforms: {
      youtube: { followers: 42_000_000, engagement: 5.8 },
      instagram: { followers: 36_000_000, engagement: 4.5 },
    },
    totalFollowers: 78_000_000,
    basePrice: 32.00,
    growthRate: 0.018,
    description: 'Indias roast king Ajey Nagar. Sharp commentary on internet culture.',
    sparkline: [26, 27, 27, 28, 28, 29, 29, 30, 30, 31, 31, 31, 32],
    verified: true,
    activeEvents: [],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // MUSIC (content-driven)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'billie-eilish',
    name: 'Billie Eilish',
    handle: '@BillieEilish',
    assetType: 'creator',
    avatar: 'https://unavatar.io/instagram/billieeilish',
    bannerUrl: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=1400&h=400&fit=crop&q=80',
    bannerGradient: 'from-green-700 via-emerald-500 to-lime-400',
    category: 'Music',
    apiIds: { youtube: 'UCiGm_E4ZwYSHV3bcW1pnSeQ', spotify: 'Billie Eilish', tiktok: 'billieeilish', instagram: 'billieeilish' },
    platforms: {
      youtube: { followers: 50_000_000, engagement: 3.5 },
      instagram: { followers: 113_000_000, engagement: 2.9 },
      spotify: { followers: 95_000_000, engagement: 7.2 },
    },
    totalFollowers: 258_000_000,
    basePrice: 45.00,
    growthRate: 0.012,
    description: 'Grammy-winning artist. Genre-defying music. Most streamed on Spotify.',
    sparkline: [38, 39, 39, 40, 40, 41, 41, 42, 42, 43, 43, 44, 45],
    verified: true,
    activeEvents: [],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // ATHLETES (performance-driven)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'virat-kohli',
    name: 'Virat Kohli',
    handle: '@imVkohli',
    assetType: 'athlete',
    avatar: 'https://unavatar.io/instagram/virat.kohli',
    bannerUrl: 'https://images.unsplash.com/photo-1540747913346-19212a4b77fb?w=1400&h=400&fit=crop&q=80',
    bannerGradient: 'from-blue-800 via-blue-600 to-sky-400',
    category: 'Cricket',
    apiIds: { sportsDb: { playerId: '34170942', teamId: '135796', sport: 'cricket' }, espnCricId: 253802, instagram: 'virat.kohli' },
    platforms: {
      instagram: { followers: 270_000_000, engagement: 2.1 },
      youtube: { followers: 1_000_000, engagement: 6.0 },
    },
    totalFollowers: 271_000_000,
    basePrice: 46.00,
    growthRate: 0.006,
    description: 'King Kohli. Most followed cricketer ever. 80+ international centuries.',
    sparkline: [40, 41, 42, 44, 46, 45, 43, 44, 46, 46, 46, 46, 46],
    verified: true,
    activeEvents: [
      { eventType: 'tournament_start', name: 'IPL 2026', ticksRemaining: 70, impactMultiplier: 0.8 },
    ],
  },
];

export const CATEGORIES = [
  'All',
  'Trending',
  'Entertainment',
  'Comedy/Roast',
  'Music',
  'Cricket',
  'Hip-Hop',
];

export const USER_AVATAR =
  'https://ui-avatars.com/api/?name=User&background=6c63ff&color=fff&size=300&bold=true&format=png';
