// ═══════════════════════════════════════════════════════════════════════════════
// REAL ATTENTION MARKETS — Layers 1-4
// ═══════════════════════════════════════════════════════════════════════════════
//
// Layer 1: per-platform attention flow A_p (rate of fresh attention NOW)
// Layer 2: archetype-weighted fusion with cross-platform follower dedup
// Layer 3: modifiers (velocity, freshness, decay, events)
// Layer 4: scoring → live p95 normalization → priceCurve → anchor
//
// Anchor price is then handed to the AMM (priceEngine.js) which adds OU walk
// and trader feedback. Coins go to 0; no floor. Price is a pure function of
// real attention plus market belief.

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const safeLog = (v) => Math.log10(Math.max(1, v));

// ── ARCHETYPES & WEIGHTS ─────────────────────────────────────────────────────
// Per-platform weight by archetype. Sum need not be 1 (rank-discount handles it).
export const ARCHETYPE_WEIGHTS = {
  musician:       { spotify: 1.0, youtube: 0.55, instagram: 0.35, tiktok: 0.45, twitch: 0.10 },
  streamer:       { twitch: 1.0,  youtube: 0.65, tiktok: 0.40, instagram: 0.25, spotify: 0.05 },
  youtuber:       { youtube: 1.0, tiktok: 0.55, instagram: 0.45, twitch: 0.20, spotify: 0.10 },
  sports_athlete: { instagram: 0.65, youtube: 0.35, tiktok: 0.40, twitch: 0.10, spotify: 0.05 },
  sports_team:    { instagram: 0.65, youtube: 0.40, tiktok: 0.30, twitch: 0.10, spotify: 0.05 },
  generalist:     { youtube: 0.7, instagram: 0.6, tiktok: 0.55, twitch: 0.30, spotify: 0.30 },
};

// Halflife (in hours) of the silence-decay modifier per archetype. Sports are
// schedule-bound; musicians get long tails; streamers fall off in days.
export const ARCHETYPE_HALFLIFE_H = {
  musician: 24 * 30,        // 30 days
  streamer: 24 * 5,         // 5 days
  youtuber: 24 * 14,        // 14 days
  sports_athlete: 24 * 21,  // 21 days (long off-season tolerance, modifier disabled when match is near)
  sports_team:    24 * 21,
  generalist: 24 * 14,
};

export function inferArchetype(creator) {
  if (creator.archetype) return creator.archetype;
  const at = creator.assetType || creator.asset_type || 'creator';
  const cat = creator.category || '';
  if (at === 'athlete') return 'sports_athlete';
  if (['Music', 'Hip-Hop', 'Bollywood'].includes(cat)) return 'musician';
  if (['Gaming/Streaming', 'Gaming'].includes(cat)) return 'streamer';
  if (['Entertainment', 'Comedy', 'Comedy/Roast', 'Gaming/Entertainment'].includes(cat)) return 'youtuber';
  return 'generalist';
}

// ═══════════════════════════════════════════════════════════════════════════════
// LAYER 1 — Per-platform attention flow A_p
// ═══════════════════════════════════════════════════════════════════════════════
// A_p is "attention being paid right now" measured per-day-equivalent.
// We map raw API fields to a unitless number, then scale logarithmically so
// 1k vs 1M doesn't blow out the score.

function asNum(v) { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : 0; }

export function getYouTubeAttention(p) {
  if (!p) return 0;
  // Recent views per video × estimated 4 videos/month gives a daily flow.
  const subs = asNum(p.followers);
  const recentAvgViews = asNum(p.recentAvgViews) || asNum(p.avgViewsPerVideo) || 0;
  const totalViews = asNum(p.viewCount);
  // Daily attention proxy: recent views per video weighted by upload cadence;
  // fallback to lifetime/days-old.
  const lifetimeDays = Math.max(30, asNum(p.channelAgeDays) || 365 * 4);
  const lifetimeFlow = totalViews / lifetimeDays;
  // Recent flow: recent video views, assume 1 video / 5 days cadence
  const recentFlow = recentAvgViews / 5;
  const flow = Math.max(recentFlow, lifetimeFlow * 0.5);
  // Subs weighted lightly (stock not flow); 0.05× baseline
  return flow + subs * 0.005;
}

export function getSpotifyAttention(p) {
  if (!p) return 0;
  const monthly = asNum(p.monthlyListeners) || asNum(p.followers) * 0.4;
  const popularity = asNum(p.popularity) || 0; // 0-100
  // Spotify monthly listeners → daily flow (÷30) × engagement boost from popularity
  return (monthly / 30) * (1 + popularity / 200);
}

export function getInstagramAttention(p) {
  if (!p) return 0;
  const followers = asNum(p.followers);
  const eng = asNum(p.engagement) / 100; // % → fraction
  // Engagement rate × followers × ~0.5 daily-impressions-per-eng
  return followers * (eng || 0.02) * 0.5;
}

export function getTikTokAttention(p) {
  if (!p) return 0;
  const followers = asNum(p.followers);
  const recentViews = asNum(p.recentAvgViews) || asNum(p.avgViewsPerVideo);
  if (recentViews > 0) return recentViews / 3; // assume video every 3 days
  return followers * 0.05; // fallback: 5% reach/day
}

export function getTwitchAttention(p) {
  if (!p) return 0;
  // average concurrent viewers × 24 hours × stream-day fraction
  const acv = asNum(p.avgViewers) || 0;
  const followers = asNum(p.followers);
  const isLive = p.isLive ? 1 : 0.4;
  const flow = acv * 24 * isLive;
  return flow > 0 ? flow : followers * 0.02;
}

export function getSportsAttention(p) {
  if (!p) return 0;
  // Schedule-bound. Big spike near matches; quiet off-season.
  // p.daysToNextMatch (negative = days since last)
  const daysToNext = p.daysToNextMatch ?? 999;
  const daysSinceLast = p.daysSinceLastMatch ?? 999;
  const baseFlow = asNum(p.followers) * 0.01;
  let mult = 1;
  if (daysToNext >= 0 && daysToNext <= 1) mult = 6;
  else if (daysToNext <= 3) mult = 3;
  else if (daysToNext <= 7) mult = 1.6;
  else if (daysSinceLast <= 1) mult = 4;
  else if (daysSinceLast <= 3) mult = 2;
  return baseFlow * mult;
}

const PLATFORM_FETCHERS = {
  youtube: getYouTubeAttention,
  spotify: getSpotifyAttention,
  instagram: getInstagramAttention,
  tiktok: getTikTokAttention,
  twitch: getTwitchAttention,
  sports: getSportsAttention,
};

// ═══════════════════════════════════════════════════════════════════════════════
// LAYER 2 — Archetype-weighted fusion with rank-discount dedup
// ═══════════════════════════════════════════════════════════════════════════════
// Same person on 5 platforms shouldn't 5× their followers. Rank platforms by
// weighted A_p, then apply discount: 1.0, 0.7, 0.5, 0.3, 0.15.

const RANK_DISCOUNT = [1.0, 0.7, 0.5, 0.3, 0.15];

export function computeTotalAttention(creator) {
  const arch = inferArchetype(creator);
  const weights = ARCHETYPE_WEIGHTS[arch] || ARCHETYPE_WEIGHTS.generalist;
  const platforms = creator.platforms || {};
  const contribs = [];
  for (const [name, fetcher] of Object.entries(PLATFORM_FETCHERS)) {
    const pData = platforms[name];
    if (!pData) continue;
    const A = fetcher(pData);
    if (A <= 0) continue;
    const w = weights[name] ?? 0.2;
    contribs.push({ platform: name, weighted: A * w, raw: A });
  }
  contribs.sort((a, b) => b.weighted - a.weighted);
  let total = 0;
  const breakdown = {};
  contribs.forEach((c, i) => {
    const discount = RANK_DISCOUNT[i] ?? 0.1;
    const v = c.weighted * discount;
    total += v;
    breakdown[c.platform] = v;
  });
  return { total, archetype: arch, breakdown };
}

// ═══════════════════════════════════════════════════════════════════════════════
// LAYER 3 — Modifiers
// ═══════════════════════════════════════════════════════════════════════════════

// M_velocity: how fast attention is changing now vs the trailing 7-day baseline.
// attentionSeries: array of {hour, total} sorted ascending
export function computeVelocityModifier(currentTotal, attentionSeries) {
  if (!attentionSeries || attentionSeries.length < 24) return 1.0;
  const now = Date.now();
  const last24h = attentionSeries.filter(s => now - new Date(s.snapshot_hour || s.hour).getTime() <= 24 * 3600 * 1000);
  const prior6d = attentionSeries.filter(s => {
    const t = new Date(s.snapshot_hour || s.hour).getTime();
    return now - t > 24 * 3600 * 1000 && now - t <= 7 * 24 * 3600 * 1000;
  });
  if (last24h.length === 0 || prior6d.length === 0) return 1.0;
  const avg24h = last24h.reduce((a, s) => a + (s.total_attention || s.total || 0), 0) / last24h.length;
  const avg6d = prior6d.reduce((a, s) => a + (s.total_attention || s.total || 0), 0) / prior6d.length;
  if (avg6d <= 0) return 1.0;
  const ratio = avg24h / avg6d;
  // Map ratio: 0.5 → 0.85, 1.0 → 1.0, 2.0 → 1.25, 5.0 → 1.6, 10× → 1.85
  return clamp(0.85 + Math.log2(Math.max(0.25, ratio)) * 0.15, 0.7, 2.0);
}

// M_freshness: fires when ANY recent item gets pulse > 5× its own lifetime daily baseline.
// Age-agnostic — old viral videos count just as much as new ones.
// items: [{viewsLast24h, lifetimeViews, ageDays}]
export function computeFreshnessModifier(items) {
  if (!items || items.length === 0) return 1.0;
  let maxPulse = 1.0;
  for (const it of items) {
    const lifetimeDailyAvg = (it.lifetimeViews || 0) / Math.max(1, it.ageDays || 1);
    if (lifetimeDailyAvg <= 0) continue;
    const pulse = (it.viewsLast24h || 0) / lifetimeDailyAvg;
    if (pulse > maxPulse) maxPulse = pulse;
  }
  // pulse 1× → 1.0, 5× → 1.15, 20× → 1.4, 100× → 1.7
  return clamp(1.0 + 0.15 * Math.log10(Math.max(1, maxPulse)), 1.0, 1.8);
}

// M_decay: silence/dormancy decay — only fires when no recent attention pulse.
// archetype-aware halflife. Sports skipped if next match within 14 days.
export function computeDecayModifier(creator, hoursSinceLastPulse) {
  const arch = inferArchetype(creator);
  if ((arch === 'sports_athlete' || arch === 'sports_team') &&
      creator.platforms?.sports?.daysToNextMatch >= 0 &&
      creator.platforms.sports.daysToNextMatch <= 14) {
    return 1.0; // protected — match incoming
  }
  const halflife = ARCHETYPE_HALFLIFE_H[arch] || ARCHETYPE_HALFLIFE_H.generalist;
  if (!hoursSinceLastPulse || hoursSinceLastPulse < halflife * 0.5) return 1.0;
  // Decay starts at 0.5× halflife, floors at 0.4 over many halflives
  const k = Math.log(2) / halflife;
  return clamp(Math.exp(-k * (hoursSinceLastPulse - halflife * 0.5)), 0.4, 1.0);
}

// M_events: combined multiplier from all active events with halflife decay.
// events: [{weight, halflifeHours, startedAt}]
export function computeEventsModifier(events) {
  if (!events || events.length === 0) return 1.0;
  const now = Date.now();
  let total = 0;
  for (const e of events) {
    const startedAt = e.startedAt || e.started_at || e.timestamp || now;
    const ageH = (now - new Date(startedAt).getTime()) / 3600000;
    const hl = e.halflifeHours || e.halflife_hours || (e.duration ? e.duration * 0.05 : 24);
    const decay = Math.pow(0.5, Math.max(0, ageH) / hl);
    // Accept new-format weight or legacy impact (already in -1..+1 range)
    const w = e.weight ?? e.impact ?? 0;
    total += w * decay;
  }
  return clamp(1.0 + total, 0.3, 3.0);
}

// ═══════════════════════════════════════════════════════════════════════════════
// LAYER 4 — Scoring + Live p95 + Price Curve
// ═══════════════════════════════════════════════════════════════════════════════

// Raw score = log(total_attention) × velocity × freshness × decay × events
// We log-compress because attention spans 4-5 orders of magnitude.
export function computeRawScore(totalAttention, modifiers = {}) {
  const { velocity = 1, freshness = 1, decay = 1, events = 1 } = modifiers;
  const base = safeLog(totalAttention); // 0..~9
  return base * velocity * freshness * decay * events;
}

// Rolling live p95 across all currently-loaded creators. Updated each tick.
// We use p95 not max so a single mega-outlier can't crush everyone else to 0.
let _livePercentile = { p95: 5.0, p50: 2.0, count: 0, ts: 0 };

export function refreshLivePercentile(creators) {
  if (!creators || creators.length === 0) return _livePercentile;
  const scores = creators.map(c => c._rawScore || 0).filter(s => s > 0).sort((a, b) => a - b);
  if (scores.length === 0) return _livePercentile;
  const p95 = scores[Math.floor(scores.length * 0.95)] || scores[scores.length - 1];
  const p50 = scores[Math.floor(scores.length * 0.50)] || 1;
  _livePercentile = { p95: Math.max(1, p95), p50: Math.max(0.5, p50), count: scores.length, ts: Date.now() };
  return _livePercentile;
}

export function getLivePercentile() { return _livePercentile; }

// Normalize raw score against live p95 → 0..1
export function normalizeScore(rawScore) {
  return clamp(rawScore / _livePercentile.p95, 0, 1);
}

// Price curve: 0..50 PC. Starts at 0 (no floor), saturates at 50.
// 50 × (1 - exp(-2.4 × x)) — at x=0.5 → ~35; at x=1.0 → ~45.5
export function priceCurve(normalized) {
  return 50 * (1 - Math.exp(-2.4 * clamp(normalized, 0, 1.5)));
}

// Convenience: full pipeline for one creator. Caller passes attention history,
// items list, hoursSinceLastPulse, events.
export function computeAnchor(creator, ctx = {}) {
  const { total, archetype, breakdown } = computeTotalAttention(creator);
  const modifiers = {
    velocity: computeVelocityModifier(total, ctx.attentionSeries),
    freshness: computeFreshnessModifier(ctx.items),
    decay: computeDecayModifier(creator, ctx.hoursSinceLastPulse),
    events: computeEventsModifier(ctx.events),
  };
  const rawScore = computeRawScore(total, modifiers);
  const normalized = normalizeScore(rawScore);
  const anchor = priceCurve(normalized);
  return { anchor, normalized, rawScore, totalAttention: total, archetype, breakdown, modifiers };
}
