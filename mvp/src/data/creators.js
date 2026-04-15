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

export const CREATORS = [];

export function computeBasePrice(totalFollowers) {
  if (!totalFollowers || totalFollowers <= 0) return 5;
  const logF = Math.log10(Math.max(totalFollowers, 1000));
  return Math.round(Math.min(50, Math.max(5, logF * 7 - 16)) * 100) / 100;
}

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
