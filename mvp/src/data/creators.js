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
  {
    id: 'pewdiepie',
    name: 'PewDiePie',
    handle: '@PewDiePie',
    assetType: 'creator',
    avatar: 'https://unavatar.io/youtube/@PewDiePie',
    bannerUrl: 'https://images.unsplash.com/photo-1493711662062-fa541aff3aa5?w=1400&h=400&fit=crop&q=80',
    bannerGradient: 'from-red-700 via-red-500 to-pink-400',
    category: 'Gaming/Entertainment',
    apiIds: { youtube: 'UC-lHJZR3Gqxm24_Vd_AJ5Yw', instagram: 'pewdiepie' },
    platforms: {
      youtube: { followers: 111_000_000, engagement: 2.8 },
      instagram: { followers: 23_000_000, engagement: 2.2 },
    },
    totalFollowers: 134_000_000,
    basePrice: 38.00,
    growthRate: -0.005,
    description: 'Felix Kjellberg. Most subscribed individual YouTuber ever. Semi-retired.',
    sparkline: [42, 41, 41, 40, 40, 39, 39, 39, 38, 38, 38, 38, 38],
    verified: true,
    activeEvents: [],
  },
  {
    id: 'tanmay-bhat',
    name: 'Tanmay Bhat',
    handle: '@TanmayBhat',
    assetType: 'creator',
    avatar: 'https://unavatar.io/youtube/@TanmayBhatYT',
    bannerUrl: 'https://images.unsplash.com/photo-1585974738771-84483dd9f89f?w=1400&h=400&fit=crop&q=80',
    bannerGradient: 'from-purple-600 via-pink-500 to-rose-400',
    category: 'Comedy',
    apiIds: { youtube: 'UC0rE2qq81of4fojo-KhO5rg', instagram: 'tanmaybhat' },
    platforms: {
      youtube: { followers: 11_000_000, engagement: 6.5 },
      instagram: { followers: 6_000_000, engagement: 5.2 },
    },
    totalFollowers: 17_000_000,
    basePrice: 18.00,
    growthRate: 0.03,
    description: 'Stand-up comedian, AIB co-founder. Reaction videos, roasts, gaming streams.',
    sparkline: [12, 13, 13, 14, 14, 15, 15, 16, 16, 17, 17, 17, 18],
    verified: true,
    activeEvents: [],
  },
  {
    id: 'techno-gamerz',
    name: 'Techno Gamerz',
    handle: '@TechnoGamerz',
    assetType: 'creator',
    avatar: 'https://unavatar.io/youtube/@TechnoGamerzOfficial',
    bannerUrl: 'https://images.unsplash.com/photo-1538481199705-c710c4e965fc?w=1400&h=400&fit=crop&q=80',
    bannerGradient: 'from-emerald-600 via-teal-500 to-cyan-400',
    category: 'Gaming',
    apiIds: { youtube: 'UCX8pnu3DYUnx8qy8V_c6oHg', instagram: 'technogamerzofficial' },
    platforms: {
      youtube: { followers: 45_000_000, engagement: 4.8 },
      instagram: { followers: 11_000_000, engagement: 3.6 },
    },
    totalFollowers: 56_000_000,
    basePrice: 30.00,
    growthRate: 0.035,
    description: 'Ujjwal Chaurasia. GTA V & Minecraft gameplay king with Hindi commentary.',
    sparkline: [22, 23, 23, 24, 25, 25, 26, 27, 27, 28, 29, 29, 30],
    verified: true,
    activeEvents: [],
  },
  {
    id: 'pokimane',
    name: 'Pokimane',
    handle: '@Pokimane',
    assetType: 'creator',
    avatar: 'https://unavatar.io/youtube/@pokimane',
    bannerUrl: 'https://images.unsplash.com/photo-1607346256330-dee7af15f7c5?w=1400&h=400&fit=crop&q=80',
    bannerGradient: 'from-violet-600 via-purple-500 to-fuchsia-400',
    category: 'Gaming/Streaming',
    apiIds: { youtube: 'UChXKjLEzAB1K7EZQey7Fm1Q', instagram: 'pokimanelol', twitch: 'pokimane', tiktok: 'pokimane' },
    platforms: {
      youtube: { followers: 7_000_000, engagement: 3.4 },
      instagram: { followers: 7_000_000, engagement: 4.1 },
      twitch: { followers: 9_000_000, engagement: 5.6 },
    },
    totalFollowers: 23_000_000,
    basePrice: 20.00,
    growthRate: 0.008,
    description: 'Biggest female streamer on Twitch. Co-founder of RTS agency.',
    sparkline: [18, 18, 18, 19, 19, 19, 19, 19, 20, 20, 20, 20, 20],
    verified: true,
    activeEvents: [],
  },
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
  // ACTORS (event-driven)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'shah-rukh-khan',
    name: 'Shah Rukh Khan',
    handle: '@iamsrk',
    assetType: 'actor',
    avatar: 'https://unavatar.io/instagram/iamsrk',
    bannerUrl: 'https://images.unsplash.com/photo-1532375810709-75b1da00537c?w=1400&h=400&fit=crop&q=80',
    bannerGradient: 'from-amber-700 via-yellow-500 to-orange-400',
    category: 'Bollywood',
    apiIds: { instagram: 'iamsrk' },
    platforms: {
      instagram: { followers: 46_000_000, engagement: 3.8 },
      youtube: { followers: 2_000_000, engagement: 5.5 },
    },
    totalFollowers: 48_000_000,
    basePrice: 42.00,
    growthRate: 0.005,  // actors grow slowly between releases
    description: 'King of Bollywood. Pathaan & Jawan shattered box office records. Cultural icon.',
    sparkline: [38, 38, 38, 39, 39, 40, 42, 44, 44, 43, 42, 42, 42],
    verified: true,
    activeEvents: [
      { eventType: 'movie_release', name: 'King (2026)', ticksRemaining: 45, impactMultiplier: 1.0 },
    ],
  },
  {
    id: 'alia-bhatt',
    name: 'Alia Bhatt',
    handle: '@aliabhatt',
    assetType: 'actor',
    avatar: 'https://unavatar.io/instagram/aliaabhatt',
    bannerUrl: 'https://images.unsplash.com/photo-1568849676085-51415703900f?w=1400&h=400&fit=crop&q=80',
    bannerGradient: 'from-rose-600 via-pink-500 to-fuchsia-400',
    category: 'Bollywood',
    apiIds: { youtube: 'UC8iJjhq3c1K1Mc-jpl51EKg', instagram: 'aliabhatt' },
    platforms: {
      instagram: { followers: 84_000_000, engagement: 2.5 },
      youtube: { followers: 1_500_000, engagement: 4.0 },
    },
    totalFollowers: 85_500_000,
    basePrice: 35.00,
    growthRate: 0.008,
    description: 'Indias biggest Gen-Z actress. Gangubai, RRR, Heart of Stone. Global crossover.',
    sparkline: [30, 31, 31, 32, 32, 33, 33, 34, 34, 34, 35, 35, 35],
    verified: true,
    activeEvents: [
      { eventType: 'award_nomination', name: 'Filmfare Best Actress', ticksRemaining: 30, impactMultiplier: 1.0 },
    ],
  },
  {
    id: 'dwayne-johnson',
    name: 'Dwayne Johnson',
    handle: '@TheRock',
    assetType: 'actor',
    avatar: 'https://unavatar.io/instagram/therock',
    bannerUrl: 'https://images.unsplash.com/photo-1534438327276-14e5300c3a48?w=1400&h=400&fit=crop&q=80',
    bannerGradient: 'from-stone-700 via-amber-600 to-yellow-400',
    category: 'Hollywood',
    apiIds: { youtube: 'UCBdw4dLCLLHmTgAOnW4V0hQ', instagram: 'therock', tiktok: 'therock' },
    platforms: {
      instagram: { followers: 400_000_000, engagement: 1.8 },
      youtube: { followers: 6_000_000, engagement: 3.2 },
    },
    totalFollowers: 406_000_000,
    basePrice: 40.00,
    growthRate: 0.003,
    description: 'Highest-paid actor in Hollywood. WWE legend turned global box office draw.',
    sparkline: [38, 38, 39, 39, 39, 40, 40, 40, 40, 40, 40, 40, 40],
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
  {
    id: 'ms-dhoni',
    name: 'MS Dhoni',
    handle: '@msdhoni',
    assetType: 'athlete',
    avatar: 'https://unavatar.io/instagram/mahi7781',
    bannerUrl: 'https://images.unsplash.com/photo-1624526267942-ab0ff8a3e972?w=1400&h=400&fit=crop&q=80',
    bannerGradient: 'from-yellow-600 via-amber-500 to-orange-400',
    category: 'Cricket',
    apiIds: { sportsDb: { teamId: '135800', sport: 'cricket' }, espnCricId: 28081, instagram: 'mahi7781' },
    platforms: {
      instagram: { followers: 40_000_000, engagement: 5.5 },
    },
    totalFollowers: 40_000_000,
    basePrice: 38.00,
    growthRate: -0.003, // retired from internationals but IPL keeps him relevant
    description: 'Captain Cool. Indias most loved cricketer. CSK legend. Retired but iconic.',
    sparkline: [42, 41, 40, 39, 38, 38, 38, 38, 39, 40, 40, 39, 38],
    verified: true,
    activeEvents: [
      { eventType: 'tournament_start', name: 'IPL 2026', ticksRemaining: 70, impactMultiplier: 1.0 },
    ],
  },
  {
    id: 'cristiano-ronaldo',
    name: 'Cristiano Ronaldo',
    handle: '@Cristiano',
    assetType: 'athlete',
    avatar: 'https://unavatar.io/instagram/cristiano',
    bannerUrl: 'https://images.unsplash.com/photo-1553778263-73a83bab9b0c?w=1400&h=400&fit=crop&q=80',
    bannerGradient: 'from-red-700 via-red-500 to-amber-400',
    category: 'Football',
    apiIds: { youtube: 'UCtxD0x6AuNNqdXO9Wp5GHew', sportsDb: { playerId: '34146304', teamId: '136022', sport: 'football' }, instagram: 'cristiano', tiktok: 'cristiano' },
    platforms: {
      instagram: { followers: 650_000_000, engagement: 1.5 },
      youtube: { followers: 70_000_000, engagement: 4.8 },
    },
    totalFollowers: 720_000_000,
    basePrice: 47.00,
    growthRate: 0.004,
    description: 'Most followed person on Earth. Al Nassr. 900+ career goals.',
    sparkline: [44, 44, 45, 45, 45, 46, 46, 46, 47, 47, 47, 47, 47],
    verified: true,
    activeEvents: [],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // BASKETBALL ATHLETES
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'lebron-james',
    name: 'LeBron James',
    handle: '@KingJames',
    assetType: 'athlete',
    avatar: 'https://unavatar.io/instagram/kingjames',
    bannerUrl: 'https://images.unsplash.com/photo-1546519638-68e109498ffc?w=1400&h=400&fit=crop&q=80',
    bannerGradient: 'from-purple-700 via-yellow-500 to-purple-600',
    category: 'Basketball',
    apiIds: { sportsDb: { playerId: '34153733', teamId: '134867', sport: 'basketball' }, nbaPlayerId: 2544, instagram: 'kingjames', tiktok: 'kingjames' },
    platforms: {
      instagram: { followers: 160_000_000, engagement: 2.0 },
      tiktok: { followers: 25_000_000, engagement: 5.5 },
    },
    totalFollowers: 185_000_000,
    basePrice: 44.00,
    growthRate: 0.004,
    description: 'King James. 4x NBA Champion. All-time leading scorer. Lakers legend.',
    sparkline: [40, 41, 41, 42, 42, 42, 43, 43, 43, 44, 44, 44, 44],
    verified: true,
    activeEvents: [],
  },
  {
    id: 'stephen-curry',
    name: 'Stephen Curry',
    handle: '@StephenCurry30',
    assetType: 'athlete',
    avatar: 'https://unavatar.io/instagram/stephencurry30',
    bannerUrl: 'https://images.unsplash.com/photo-1504450758481-7338eba7524a?w=1400&h=400&fit=crop&q=80',
    bannerGradient: 'from-blue-600 via-yellow-400 to-blue-500',
    category: 'Basketball',
    apiIds: { sportsDb: { playerId: '34160611', teamId: '134865', sport: 'basketball' }, nbaPlayerId: 115, instagram: 'stephencurry30', tiktok: 'stephencurry30' },
    platforms: {
      instagram: { followers: 50_000_000, engagement: 2.5 },
      tiktok: { followers: 10_000_000, engagement: 4.8 },
    },
    totalFollowers: 60_000_000,
    basePrice: 36.00,
    growthRate: 0.006,
    description: 'Greatest shooter of all time. 4x NBA Champion. Warriors dynasty architect.',
    sparkline: [30, 31, 31, 32, 33, 33, 34, 34, 35, 35, 35, 36, 36],
    verified: true,
    activeEvents: [],
  },
];

export const CATEGORIES = [
  'All',
  'Trending',
  'Entertainment',
  'Comedy',
  'Comedy/Roast',
  'Gaming',
  'Gaming/Entertainment',
  'Gaming/Streaming',
  'Music',
  'Bollywood',
  'Hollywood',
  'Cricket',
  'Football',
  'Basketball',
];

export const USER_AVATAR =
  'https://ui-avatars.com/api/?name=User&background=6c63ff&color=fff&size=300&bold=true&format=png';
