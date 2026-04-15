/**
 * priceEngine.js — Popclout Attention Market v2
 *
 * Pipeline:
 *   APIs → NORMALIZE (0-1) → ATTENTION SCORE → MOMENTUM → STABILITY → AMM → PRICE
 *
 * Core systems:
 *   1. NORMALIZATION — everything to 0-1 scale (YouTube subs, Twitch viewers, Spotify 0-100)
 *   2. ATTENTION SCORE — single truth value per creator (weighted blend of all platforms)
 *   3. MOMENTUM — currentScore - previousScore (drives spikes and drops)
 *   4. EVENT DECAY — events *= 0.9 per cycle (temporary, realistic)
 *   5. STABILITY — log(followers) dampens big creators, amplifies small ones
 *   6. AMM POOL — constant-product market maker (x*y=k, like Uniswap v2)
 *      - Trades move price proportionally to pool depth
 *      - Big creators → deeper pool → smaller price impact per dollar
 *      - Pool slowly reverts toward attention-score fair value each tick
 *
 * Additional systems:
 *   - Price Memory (EMA smoothing)
 *   - Circuit Breaker (15% max per tick)
 *   - Mean Reversion (restoring force at extremes)
 *   - Order Book Simulation (slippage preview)
 */

// ── Constants ────────────────────────────────────────────────────────────────

export const SPREAD = 0.04;

const CIRCUIT_BREAKER_THRESHOLD = 0.08;
const MEAN_REVERSION_UPPER = 3.0;
const MEAN_REVERSION_LOWER = 0.3;
const MEAN_REVERSION_STRENGTH = 0.02;

const DEMAND_DECAY = 0.95;

// ── AMM (Automated Market Maker) — constant-product x*y=k ────────────────────
// Trades move price exactly as they do in Uniswap v2:
//   - Buy:  spend currency → receive shares, price goes up
//   - Sell: spend shares  → receive currency, price goes down
// Price impact = f(tradeSize / poolDepth). Big pools → tiny impact per dollar.
export const AMM_FEE = 0.003;               // 0.3% swap fee (matches Uniswap v2)
const AMM_POOL_BASE = 8_000;               // Minimum pool depth ($8K virtual liquidity)
const AMM_POOL_SCALE = 492_000;            // Up to +$492K for billion-follower creators
const AMM_REVERSION_RATE = 0.002;          // Pool reverts 0.2% toward fundamental per tick (trades persist ~25 min)

const VOLATILITY_EMA_ALPHA = 0.1;
const DEFAULT_VOLATILITY = 0.01;

const MAX_MOMENTUM_IMPACT = 0.04;
const MOMENTUM_DECAY = 0.90;
const MOMENTUM_SENSITIVITY = 0.35;

const PRICE_MEMORY_ALPHA = 0.35;

const LIQUIDITY_POOL_FACTOR = 0.1;
const ORDER_BOOK_LEVELS = 10;
const ORDER_BOOK_LEVEL_SPACING = 0.001;

const EVENT_DECAY_FACTOR = 0.9; // events lose 10% impact per tick

// ── Category Norms ───────────────────────────────────────────────────────────

const CATEGORY_NORMS = {
  'Entertainment':       { avgEngagement: 0.035, avgGrowth: 0.015, volatilityBase: 1.0 },
  'Comedy':              { avgEngagement: 0.045, avgGrowth: 0.020, volatilityBase: 1.1 },
  'Comedy/Roast':        { avgEngagement: 0.050, avgGrowth: 0.018, volatilityBase: 1.2 },
  'Gaming':              { avgEngagement: 0.040, avgGrowth: 0.025, volatilityBase: 1.3 },
  'Gaming/Entertainment':{ avgEngagement: 0.030, avgGrowth: 0.010, volatilityBase: 0.9 },
  'Gaming/Streaming':    { avgEngagement: 0.045, avgGrowth: 0.012, volatilityBase: 1.2 },
  'Music':               { avgEngagement: 0.025, avgGrowth: 0.010, volatilityBase: 0.8 },
  'Bollywood':           { avgEngagement: 0.030, avgGrowth: 0.005, volatilityBase: 0.5 },
  'Hollywood':           { avgEngagement: 0.020, avgGrowth: 0.003, volatilityBase: 0.4 },
  'Cricket':             { avgEngagement: 0.025, avgGrowth: 0.006, volatilityBase: 1.5 },
  'Football':            { avgEngagement: 0.015, avgGrowth: 0.004, volatilityBase: 1.3 },
  'Basketball':          { avgEngagement: 0.030, avgGrowth: 0.005, volatilityBase: 1.4 },
  '_default':            { avgEngagement: 0.035, avgGrowth: 0.015, volatilityBase: 1.0 },
};

export function getCategoryNorms(category) {
  return CATEGORY_NORMS[category] || CATEGORY_NORMS['_default'];
}

// ── Per-Creator State ────────────────────────────────────────────────────────

const volatilityState = new Map();
const momentumState = new Map();
const orderBookState = new Map();
const priceMemoryState = new Map();
const demandPressureState = new Map();
const ammPoolState = new Map();         // creatorId → { xReserve, yReserve, k }

/** Attention score history — tracks previous score for momentum calculation */
const attentionState = new Map();

/** Content performance decay — viral posts shouldn't boost price forever */
const contentDecayState = new Map();
const CONTENT_DECAY_RATE = 0.95;   // per hour — loses ~40% in 10h, ~85% in 48h
const CONTENT_BASELINE = 0.3;      // minimum (nobody drops to 0)

// ── Helpers ──────────────────────────────────────────────────────────────────

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function gaussianRandom() {
  const u1 = Math.random();
  const u2 = Math.random();
  return Math.sqrt(-2.0 * Math.log(u1 || 1e-10)) * Math.cos(2.0 * Math.PI * u2);
}

// ═══════════════════════════════════════════════════════════════════════════════
// 1. NORMALIZATION — everything to 0-1 scale
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Reference maximums for normalization.
 * These represent the "ceiling" for each metric — the theoretical max a creator
 * could have. Anything above gets clamped to 1.0.
 */
const NORM_REFERENCE = {
  // Follower ceilings per platform
  youtubeFollowers:   300_000_000,  // MrBeast-tier
  instagramFollowers: 700_000_000,  // Cristiano-tier
  tiktokFollowers:    200_000_000,  // Khaby Lame-tier
  spotifyFollowers:   120_000_000,  // Taylor Swift-tier
  twitchViewCount:    800_000_000,  // total channel views (all-time)

  // Engagement ceilings (these vary by platform)
  youtubeEngagement:  10.0,   // % — 10% engagement on YouTube is god-tier
  instagramEngagement: 8.0,   // % — 8% on Instagram is insane
  tiktokEngagement:   15.0,   // % — TikTok naturally has higher engagement
  spotifyPopularity:  100,    // Spotify 0-100 scale
  twitchViewers:      100_000, // peak concurrent viewers

  // Growth rate ceiling
  maxGrowthRate:      0.10,   // 10% growth per cycle
};

/**
 * Normalize a single value to 0-1 using log scale.
 * Log scale prevents huge creators from completely dominating.
 * A creator with 100M followers scores ~0.9, not 100x more than 1M (~0.7).
 */
function logNormalize(value, max) {
  if (value <= 0 || max <= 0) return 0;
  return clamp(Math.log10(1 + value) / Math.log10(1 + max), 0, 1);
}

/**
 * Normalize a value linearly to 0-1.
 * Used for metrics that are already on a reasonable scale (engagement %, Spotify 0-100).
 */
function linearNormalize(value, max) {
  if (max <= 0) return 0;
  return clamp(value / max, 0, 1);
}

/**
 * Compute normalized platform scores (all 0-1) for a creator.
 *
 * Each platform produces TWO normalized values:
 *   - reach: how many people follow/view (log-scaled)
 *   - engagement: how active/engaged the audience is (linear-scaled)
 *
 * The combined platform score = (reach * 0.4 + engagement * 0.6)
 * Because engagement matters MORE than raw reach.
 */
function normalizePlatformScores(platforms) {
  const scores = {};

  if (!platforms || typeof platforms !== 'object') return scores;

  // YouTube
  if (platforms.youtube) {
    const yt = platforms.youtube;
    const reach = logNormalize(yt.followers || 0, NORM_REFERENCE.youtubeFollowers);
    const eng = linearNormalize(yt.engagement || 0, NORM_REFERENCE.youtubeEngagement);
    scores.youtube = reach * 0.4 + eng * 0.6;
  }

  // Instagram
  if (platforms.instagram) {
    const ig = platforms.instagram;
    const reach = logNormalize(ig.followers || 0, NORM_REFERENCE.instagramFollowers);
    const eng = linearNormalize(ig.engagement || 0, NORM_REFERENCE.instagramEngagement);
    scores.instagram = reach * 0.4 + eng * 0.6;
  }

  // TikTok
  if (platforms.tiktok) {
    const tt = platforms.tiktok;
    const reach = logNormalize(tt.followers || 0, NORM_REFERENCE.tiktokFollowers);
    const eng = linearNormalize(tt.engagement || 0, NORM_REFERENCE.tiktokEngagement);
    scores.tiktok = reach * 0.4 + eng * 0.6;
  }

  // Spotify
  if (platforms.spotify) {
    const sp = platforms.spotify;
    const reach = logNormalize(sp.followers || 0, NORM_REFERENCE.spotifyFollowers);
    const eng = linearNormalize(sp.popularity || sp.engagement * 10 || 0, NORM_REFERENCE.spotifyPopularity);
    scores.spotify = reach * 0.4 + eng * 0.6;
  }

  // Twitch
  if (platforms.twitch) {
    const tw = platforms.twitch;
    const reach = logNormalize(tw.viewCount || tw.followers || 0, NORM_REFERENCE.twitchViewCount);
    const eng = tw.isLive
      ? linearNormalize(tw.viewerCount || 0, NORM_REFERENCE.twitchViewers)
      : linearNormalize(tw.engagement || 0, 10.0) * 0.3; // offline = low engagement score
    scores.twitch = reach * 0.3 + eng * 0.7; // Twitch is engagement-heavy (live viewers matter most)
  }

  return scores;
}

// ═══════════════════════════════════════════════════════════════════════════════
// 2. ATTENTION SCORE — single truth value per creator
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Platform weights for the attention score.
 * These determine how much each platform contributes to the overall score.
 *
 * YouTube + Instagram = 45% (the two biggest reach platforms)
 * TikTok = 20% (highest hype signal, fastest growth indicator)
 * Spotify = 10% (opt-in attention, very high quality signal)
 * Twitch = 5% (niche but live viewers = real-time attention)
 * Sports Events = 10% (for athletes, this is the main driver)
 * Growth = 10% (is this creator accelerating?)
 */
/**
 * Base attention weights — these get ADJUSTED per creator type.
 *
 * YouTuber → content matters most (videos, upload frequency)
 * Celebrity → personality matters most (Instagram followers, brand)
 * Athlete → performance matters most (match results, individual stats)
 * Musician → releases matter most (Spotify, new songs)
 */
const BASE_ATTENTION_WEIGHTS = {
  youtube:  0.20,
  instagram: 0.15,
  tiktok:   0.15,
  spotify:  0.08,
  twitch:   0.05,
  sports:   0.07,
  growth:   0.10,
  content:  0.20,
};

/**
 * Type-specific weight multipliers.
 * Content-driven creators boost content weight.
 * Personality-driven celebs boost reach (followers) weight.
 * Athletes boost sports + content (match performance).
 */
const TYPE_WEIGHT_OVERRIDES = {
  creator: { content: 0.30, youtube: 0.22, tiktok: 0.18, instagram: 0.10, sports: 0.00, growth: 0.12 },
  actor:   { content: 0.10, youtube: 0.10, instagram: 0.25, tiktok: 0.10, spotify: 0.05, sports: 0.00, growth: 0.05 },
  athlete: { content: 0.25, sports: 0.25, youtube: 0.08, instagram: 0.12, tiktok: 0.08, spotify: 0.02, growth: 0.10 },
};

function getAttentionWeights(assetType) {
  return TYPE_WEIGHT_OVERRIDES[assetType] || BASE_ATTENTION_WEIGHTS;
}

/**
 * Compute the unified ATTENTION SCORE (0-1) for a creator.
 *
 * This is the SINGLE TRUTH VALUE that drives everything.
 *
 * Missing platforms are handled gracefully — their weight gets redistributed
 * to platforms that DO have data, so a creator with only YouTube + Instagram
 * still gets a fair score.
 *
 * Weights are DYNAMIC per creator type:
 *   - YouTuber: content 30%, YouTube 22%, TikTok 18%
 *   - Celebrity: Instagram 25%, content 10%
 *   - Athlete: sports 25%, content 25%, Instagram 12%
 */
export function computeAttentionScore(creator) {
  const platformScores = normalizePlatformScores(creator.platforms);

  // Growth score (0-1)
  const growthNorm = linearNormalize(
    Math.max(0, creator.growthRate || 0),
    NORM_REFERENCE.maxGrowthRate
  );

  // Sports score (0-1) — based on recent form if athlete
  let sportsScore = 0;
  if (creator._sportsData) {
    const { wins = 0, losses = 0 } = creator._sportsData;
    const total = wins + losses;
    if (total > 0) {
      sportsScore = wins / total; // simple win rate
      if (creator._sportsData._matchDay) sportsScore *= 1.3; // boost on match day
      sportsScore = clamp(sportsScore, 0, 1);
    }
  }

  // Build the weighted sum with DYNAMIC weights per creator type
  const weights = getAttentionWeights(creator.assetType || 'creator');
  let totalWeight = 0;
  let weightedSum = 0;

  const addScore = (key, score) => {
    const weight = weights[key] ?? BASE_ATTENTION_WEIGHTS[key] ?? 0;
    if (score !== undefined && score !== null) {
      weightedSum += score * weight;
      totalWeight += weight;
    }
  };

  addScore('youtube', platformScores.youtube);
  addScore('instagram', platformScores.instagram);
  addScore('tiktok', platformScores.tiktok);
  addScore('spotify', platformScores.spotify);
  addScore('twitch', platformScores.twitch);
  addScore('sports', sportsScore);
  addScore('growth', growthNorm);

  // Content Performance Score (0-1) with EXPONENTIAL DECAY
  // A viral video boosts price when it happens, then fades over hours.
  // On each data sync, the raw score is refreshed from live API data.
  // Between syncs, it decays toward CONTENT_BASELINE (0.3).
  const rawContentPerf = creator._contentPerformance || 0;
  if (rawContentPerf > 0) {
    const cState = contentDecayState.get(creator.id);

    let decayedContent = rawContentPerf;
    if (cState && rawContentPerf === cState.score) {
      // Same raw score as last time — apply exponential decay
      const hoursSince = (Date.now() - cState.refreshedAt) / (1000 * 60 * 60);
      const decay = Math.pow(CONTENT_DECAY_RATE, hoursSince);
      decayedContent = CONTENT_BASELINE + (rawContentPerf - CONTENT_BASELINE) * decay;
      decayedContent = Math.max(CONTENT_BASELINE, decayedContent);
    } else {
      // New data from sync — reset decay timer
      contentDecayState.set(creator.id, { score: rawContentPerf, refreshedAt: Date.now() });
    }

    addScore('content', decayedContent);
  }

  const attentionScore = totalWeight > 0 ? weightedSum / totalWeight : 0.4;

  // Platform diversity bonus: +5% for each additional active platform beyond 2
  const activePlatformCount = Object.keys(platformScores).length;
  const diversityBonus = Math.max(0, (activePlatformCount - 2) * 0.05);

  return clamp(attentionScore + diversityBonus, 0, 1);
}

// ═══════════════════════════════════════════════════════════════════════════════
// 3. ATTENTION MOMENTUM — are they going UP or DOWN?
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Compute attention momentum = currentScore - previousScore.
 *
 * Positive momentum = "this creator is blowing up" → price goes up
 * Negative momentum = "this creator is fading" → price drops
 * Zero = stable, no edge
 *
 * Uses EMA smoothing to prevent jitter.
 */
function updateAttentionMomentum(creatorId, currentScore) {
  const prev = attentionState.get(creatorId);

  if (!prev) {
    attentionState.set(creatorId, {
      prevScore: currentScore,
      momentum: 0,
      smoothedScore: currentScore,
    });
    return { momentum: 0, smoothedScore: currentScore };
  }

  const rawMomentum = currentScore - prev.prevScore;
  // EMA smooth: 30% new + 70% old (prevents noise from causing fake spikes)
  const smoothedMomentum = 0.3 * rawMomentum + 0.7 * prev.momentum;
  const smoothedScore = 0.3 * currentScore + 0.7 * prev.smoothedScore;

  attentionState.set(creatorId, {
    prevScore: currentScore,
    momentum: smoothedMomentum,
    smoothedScore,
  });

  return { momentum: smoothedMomentum, smoothedScore };
}

/**
 * Get the current attention state for a creator (for UI display).
 */
export function getAttentionState(creatorId) {
  return attentionState.get(creatorId) || { prevScore: 0.5, momentum: 0, smoothedScore: 0.5 };
}

// ═══════════════════════════════════════════════════════════════════════════════
// 4. EVENT DECAY — events *= 0.9 per cycle (temporary, realistic)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Calculate event impact with multiplicative decay.
 *
 * Old system: sqrt(ticksRemaining / duration) — hard to understand
 * New system: impactMultiplier *= 0.9 per tick — simple, predictable, realistic
 *
 * Events start strong and fade exponentially. After ~20 ticks, impact is ~12% of original.
 * After ~40 ticks, impact is ~1.5% — basically gone.
 */
export function calculateEventImpact(activeEvents, eventTypes) {
  if (!activeEvents || activeEvents.length === 0) {
    return { totalImpact: 0, dominantEvent: null, decayedEvents: [] };
  }

  let totalImpact = 0;
  let dominantEvent = null;
  let maxAbsImpact = 0;
  const decayedEvents = [];

  for (const event of activeEvents) {
    const eventDef = eventTypes?.[event.eventType];
    if (!eventDef || event.ticksRemaining <= 0) continue;

    // Core impact = base impact * current multiplier (which decays each tick)
    const impact = eventDef.impact * (event.impactMultiplier || 1.0);
    totalImpact += impact;

    if (Math.abs(impact) > maxAbsImpact) {
      maxAbsImpact = Math.abs(impact);
      dominantEvent = { ...event, currentImpact: impact, label: eventDef.label, icon: eventDef.icon };
    }

    // Decay: multiplier *= 0.9 AND ticksRemaining -= 1
    decayedEvents.push({
      ...event,
      ticksRemaining: event.ticksRemaining - 1,
      impactMultiplier: (event.impactMultiplier || 1.0) * EVENT_DECAY_FACTOR,
    });
  }

  // Cap total event impact at ±40%
  totalImpact = clamp(totalImpact, -0.40, 0.40);

  return {
    totalImpact,
    dominantEvent,
    decayedEvents: decayedEvents.filter(e => e.ticksRemaining > 0 && Math.abs(e.impactMultiplier) > 0.01),
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// 5. STABILITY LAYER — big creators stable, small creators explosive
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Compute stability factor based on total followers.
 *
 * stability = log10(totalFollowers) / log10(maxPossibleFollowers)
 *
 * Result: 0.0 (tiny, explosive) to 1.0 (massive, stable)
 *
 * Usage: finalMovement = rawMovement / (1 + stability * stabilityDamping)
 *
 * Examples:
 *   Billie Eilish (255M) → stability ≈ 0.95 → movements are DAMPED
 *   Tanmay Bhat (17M)   → stability ≈ 0.82 → more volatile
 *   New creator (100K)   → stability ≈ 0.57 → EXPLOSIVE movements
 */
function computeStability(totalFollowers) {
  const maxFollowers = 1_000_000_000; // 1 billion ceiling
  if (totalFollowers <= 0) return 0;
  return clamp(Math.log10(totalFollowers) / Math.log10(maxFollowers), 0, 1);
}

/**
 * Apply stability damping to a price movement.
 *
 * Big creators: movement is reduced (they're "blue chip" — stable)
 * Small creators: movement is amplified (they're "penny stock" — volatile)
 *
 * @param {number} rawMovement - The raw price change (as fraction of price)
 * @param {number} stability - Stability factor (0-1)
 * @returns {number} Damped movement
 */
function applyStability(rawMovement, stability) {
  // Damping: at stability=1.0, movement is reduced by ~60%
  // At stability=0.0, movement is amplified by ~40%
  const dampingFactor = 0.4 + stability * 0.6; // range: 0.4 (small) to 1.0 (big)
  // Invert: big = damped, small = amplified
  return rawMovement / dampingFactor;
}

// ═══════════════════════════════════════════════════════════════════════════════
// Existing systems (updated)
// ═══════════════════════════════════════════════════════════════════════════════

// ── Market Hours ─────────────────────────────────────────────────────────────

export function getMarketHoursMultiplier(now) {
  const date = now || new Date();
  const hour = date.getUTCHours() + date.getUTCMinutes() / 60;
  const peakHour = 17.5;
  const radians = ((hour - peakHour) / 24) * 2 * Math.PI;
  const wave = Math.cos(radians);
  return 0.6 + ((wave + 1) / 2) * 0.9; // 0.6 to 1.5
}

// ── Volatility ───────────────────────────────────────────────────────────────

function getVolatilityState(creatorId, currentPrice) {
  if (!volatilityState.has(creatorId)) {
    volatilityState.set(creatorId, { emaVolatility: DEFAULT_VOLATILITY, lastPrice: currentPrice });
  }
  return volatilityState.get(creatorId);
}

export function updateVolatility(creatorId, newPrice, volumeFactor = 1) {
  const state = getVolatilityState(creatorId, newPrice);
  if (state.lastPrice <= 0 || newPrice <= 0) { state.lastPrice = newPrice; return state.emaVolatility; }
  const logReturn = Math.abs(Math.log(newPrice / state.lastPrice));
  const instantVol = logReturn * Math.max(1, Math.sqrt(volumeFactor));
  state.emaVolatility = VOLATILITY_EMA_ALPHA * instantVol + (1 - VOLATILITY_EMA_ALPHA) * state.emaVolatility;
  state.lastPrice = newPrice;
  return state.emaVolatility;
}

export function getVolatility(creatorId) {
  return volatilityState.get(creatorId)?.emaVolatility || DEFAULT_VOLATILITY;
}

// ── Order Book ───────────────────────────────────────────────────────────────

export function initOrderBook(creatorId, midPrice, marketCap) {
  const baseLiquidity = marketCap * LIQUIDITY_POOL_FACTOR / ORDER_BOOK_LEVELS;
  const bids = [], asks = [];
  for (let i = 1; i <= ORDER_BOOK_LEVELS; i++) {
    const dist = i * ORDER_BOOK_LEVEL_SPACING;
    const depth = 1 / (1 + i * 0.3);
    const qty = baseLiquidity * depth * (0.8 + Math.random() * 0.4);
    bids.push({ price: midPrice * (1 - dist), quantity: qty });
    asks.push({ price: midPrice * (1 + dist), quantity: qty });
  }
  const book = { bids, asks };
  orderBookState.set(creatorId, book);
  return book;
}

export function getOrderBook(creatorId, midPrice, marketCap) {
  if (!orderBookState.has(creatorId)) return initOrderBook(creatorId, midPrice, marketCap);
  return orderBookState.get(creatorId);
}

export function simulateOrderBookSlippage(creatorId, midPrice, marketCap, tradeSize, side) {
  const book = getOrderBook(creatorId, midPrice, marketCap);
  const levels = side === 'buy' ? book.asks : book.bids;
  let remaining = Math.abs(tradeSize), totalCost = 0, totalFilled = 0;
  for (const level of levels) {
    if (remaining <= 0) break;
    const fill = Math.min(remaining, level.quantity);
    totalCost += (fill / level.price) * level.price;
    totalFilled += fill / level.price;
    remaining -= fill;
  }
  if (remaining > 0 && levels.length > 0) {
    const worst = levels[levels.length - 1].price;
    const spread = remaining / (marketCap * LIQUIDITY_POOL_FACTOR + remaining);
    const extra = side === 'buy' ? worst * (1 + spread) : worst * (1 - spread);
    totalCost += (remaining / extra) * extra;
    totalFilled += remaining / extra;
  }
  const avg = totalFilled > 0 ? totalCost / totalFilled : midPrice;
  const slippage = Math.abs(avg - midPrice) / midPrice;
  return { avgExecutionPrice: avg, slippage, priceImpact: slippage };
}

// ── Circuit Breaker ──────────────────────────────────────────────────────────

export function applyCircuitBreaker(previousPrice, proposedPrice) {
  if (previousPrice <= 0) return { price: proposedPrice, circuitBreakerTriggered: false };
  const change = (proposedPrice - previousPrice) / previousPrice;
  if (Math.abs(change) > CIRCUIT_BREAKER_THRESHOLD) {
    return { price: previousPrice * (1 + Math.sign(change) * CIRCUIT_BREAKER_THRESHOLD), circuitBreakerTriggered: true };
  }
  return { price: proposedPrice, circuitBreakerTriggered: false };
}

// ── Mean Reversion ───────────────────────────────────────────────────────────

export function applyMeanReversion(currentPrice, basePrice) {
  if (basePrice <= 0) return currentPrice;
  const ratio = currentPrice / basePrice;
  if (ratio > MEAN_REVERSION_UPPER) {
    const excess = (ratio - MEAN_REVERSION_UPPER) / MEAN_REVERSION_UPPER;
    return currentPrice * (1 - MEAN_REVERSION_STRENGTH * Math.min(excess, 1.0));
  }
  if (ratio < MEAN_REVERSION_LOWER) {
    const deficit = (MEAN_REVERSION_LOWER - ratio) / MEAN_REVERSION_LOWER;
    return currentPrice * (1 + MEAN_REVERSION_STRENGTH * Math.min(deficit, 1.0));
  }
  return currentPrice;
}

// ── Price Momentum ───────────────────────────────────────────────────────────

export function updateMomentum(creatorId, currentPrice, previousPrice) {
  const prevMomentum = momentumState.get(creatorId) || 0;
  if (previousPrice <= 0 || currentPrice <= 0) return 0;
  const tickReturn = (currentPrice - previousPrice) / previousPrice;
  const newMomentum = MOMENTUM_DECAY * prevMomentum + MOMENTUM_SENSITIVITY * tickReturn;
  momentumState.set(creatorId, newMomentum);
  return clamp(newMomentum, -MAX_MOMENTUM_IMPACT, MAX_MOMENTUM_IMPACT);
}

export function getMomentum(creatorId) {
  return momentumState.get(creatorId) || 0;
}

// ── Price Memory (EMA smoothing) ─────────────────────────────────────────────

export function applyPriceMemory(creatorId, rawPrice) {
  const prev = priceMemoryState.get(creatorId);
  if (prev === undefined) { priceMemoryState.set(creatorId, rawPrice); return rawPrice; }
  const smoothed = PRICE_MEMORY_ALPHA * rawPrice + (1 - PRICE_MEMORY_ALPHA) * prev;
  priceMemoryState.set(creatorId, smoothed);
  return smoothed;
}

// ── Demand Pressure (UI) ─────────────────────────────────────────────────────

export function computeDemandPressure(buyVolume, sellVolume) {
  const total = buyVolume + sellVolume;
  if (total < 10) return { label: 'Low Activity', intensity: 0, direction: 'neutral' };
  const ratio = (buyVolume + 1) / (sellVolume + 1);
  if (ratio > 3.0) return { label: 'Extreme Demand', intensity: 1.0, direction: 'buy' };
  if (ratio > 2.0) return { label: 'High Demand', intensity: 0.8, direction: 'buy' };
  if (ratio > 1.3) return { label: 'Buy Pressure', intensity: 0.5, direction: 'buy' };
  if (ratio > 0.77) return { label: 'Balanced', intensity: 0.2, direction: 'neutral' };
  if (ratio > 0.5) return { label: 'Sell Pressure', intensity: 0.5, direction: 'sell' };
  if (ratio > 0.33) return { label: 'Heavy Selling', intensity: 0.8, direction: 'sell' };
  return { label: 'Extreme Sell-off', intensity: 1.0, direction: 'sell' };
}

export function getDemandPressure(creatorId) {
  return demandPressureState.get(creatorId) || { label: 'Low Activity', intensity: 0, direction: 'neutral' };
}

// ── AMM Pool (Constant-Product Market Maker: x * y = k) ──────────────────────
//
// Each creator has a virtual liquidity pool. Like Uniswap v2:
//   BUY:  add currency (y) → remove shares (x) → price = y/x goes up
//   SELL: add shares (x) → remove currency (y) → price = y/x goes down
//
// Pool depth scales with follower count so mega-creators need massive trades to move.
// The pool slowly reverts toward the attention-score fair value each tick (arbitrage).

function computePoolLiquidity(totalFollowers) {
  const logFollowers = Math.log10(Math.max(100, totalFollowers));
  const logMax = Math.log10(1_000_000_000);
  const scale = Math.pow(logFollowers / logMax, 2.2);
  return AMM_POOL_BASE + AMM_POOL_SCALE * scale;
}

function getOrInitPool(creatorId, fundamentalPrice, totalFollowers) {
  if (!ammPoolState.has(creatorId)) {
    const liquidity = computePoolLiquidity(totalFollowers || 1_000_000);
    const xReserve = liquidity / fundamentalPrice;
    const yReserve = liquidity;
    ammPoolState.set(creatorId, { xReserve, yReserve, k: xReserve * yReserve });
  }
  return ammPoolState.get(creatorId);
}

function revertPoolTowardFundamental(creatorId, fundamentalPrice, totalFollowers) {
  const pool = getOrInitPool(creatorId, fundamentalPrice, totalFollowers);
  const currentPoolPrice = pool.yReserve / pool.xReserve;
  const deviation = Math.abs(currentPoolPrice / fundamentalPrice - 1);
  if (deviation < 0.0001) return;
  const newPoolPrice = currentPoolPrice + (fundamentalPrice - currentPoolPrice) * AMM_REVERSION_RATE;
  pool.xReserve = Math.sqrt(pool.k / newPoolPrice);
  pool.yReserve = Math.sqrt(pool.k * newPoolPrice);
}

function getAMMPriceRatio(creatorId, fundamentalPrice, totalFollowers) {
  const pool = getOrInitPool(creatorId, fundamentalPrice, totalFollowers);
  const poolPrice = pool.yReserve / pool.xReserve;
  return poolPrice / fundamentalPrice;
}

/**
 * Apply a trade to the AMM pool and return execution details.
 * This mutates the pool state — call this once per actual trade, not for UI previews.
 *
 * BUY:  pass { isBuy: true,  amount: currencyToSpend }  → returns { sharesOut, effectivePrice, priceImpact }
 * SELL: pass { isBuy: false, amount: sharesToSell }     → returns { amountOut, effectivePrice, priceImpact }
 *
 * effectivePrice = actual average price per share (includes slippage + fee).
 * priceImpact    = % change in pool price from this trade (signed).
 */
export function applyAMMTrade(creatorId, amount, isBuy, fundamentalPrice, totalFollowers) {
  const pool = getOrInitPool(creatorId, fundamentalPrice, totalFollowers);
  const prePrice = pool.yReserve / pool.xReserve;

  if (isBuy) {
    const amountAfterFee = amount * (1 - AMM_FEE);
    const newYReserve = pool.yReserve + amountAfterFee;
    const newXReserve = pool.k / newYReserve;
    const sharesOut = pool.xReserve - newXReserve;

    if (sharesOut <= 0 || !isFinite(sharesOut)) {
      return { sharesOut: amount / fundamentalPrice, effectivePrice: fundamentalPrice, priceImpact: 0, newPoolPrice: prePrice };
    }

    pool.xReserve = newXReserve;
    pool.yReserve = newYReserve;
    const newPoolPrice = pool.yReserve / pool.xReserve;
    const effectivePrice = amount / sharesOut;
    const priceImpact = (newPoolPrice - prePrice) / prePrice;
    return { sharesOut, effectivePrice, priceImpact, newPoolPrice };

  } else {
    const sharesAfterFee = amount * (1 - AMM_FEE);
    const newXReserve = pool.xReserve + sharesAfterFee;
    const newYReserve = pool.k / newXReserve;
    const amountOut = pool.yReserve - newYReserve;

    if (amountOut <= 0 || !isFinite(amountOut)) {
      return { amountOut: amount * fundamentalPrice * (1 - AMM_FEE), effectivePrice: fundamentalPrice * (1 - AMM_FEE), priceImpact: 0, newPoolPrice: prePrice };
    }

    pool.xReserve = newXReserve;
    pool.yReserve = newYReserve;
    const newPoolPrice = pool.yReserve / pool.xReserve;
    const effectivePrice = amountOut / amount;
    const priceImpact = (newPoolPrice - prePrice) / prePrice;
    return { amountOut, effectivePrice, priceImpact, newPoolPrice };
  }
}

/**
 * Preview a trade WITHOUT mutating pool state. Use for UI "you'll receive ~X" estimates.
 */
export function previewAMMTrade(creatorId, amount, isBuy, fundamentalPrice, totalFollowers) {
  const pool = getOrInitPool(creatorId, fundamentalPrice, totalFollowers);
  const prePrice = pool.yReserve / pool.xReserve;

  if (isBuy) {
    const amountAfterFee = amount * (1 - AMM_FEE);
    const newYReserve = pool.yReserve + amountAfterFee;
    const newXReserve = pool.k / newYReserve;
    const sharesOut = pool.xReserve - newXReserve;
    if (sharesOut <= 0 || !isFinite(sharesOut)) return { sharesOut: amount / fundamentalPrice, effectivePrice: fundamentalPrice, priceImpact: 0 };
    const effectivePrice = amount / sharesOut;
    const newPoolPrice = newYReserve / newXReserve;
    return { sharesOut, effectivePrice, priceImpact: (newPoolPrice - prePrice) / prePrice };
  } else {
    const sharesAfterFee = amount * (1 - AMM_FEE);
    const newXReserve = pool.xReserve + sharesAfterFee;
    const newYReserve = pool.k / newXReserve;
    const amountOut = pool.yReserve - newYReserve;
    if (amountOut <= 0 || !isFinite(amountOut)) return { amountOut: amount * fundamentalPrice * (1 - AMM_FEE), effectivePrice: fundamentalPrice * (1 - AMM_FEE), priceImpact: 0 };
    const effectivePrice = amountOut / amount;
    const newPoolPrice = newYReserve / newXReserve;
    return { amountOut, effectivePrice, priceImpact: (newPoolPrice - prePrice) / prePrice };
  }
}

// ── Event Spawning ──────────────────────────────────────────────────────────
//
// Positive event detection:
//   - Video gets >3x average views = viral (handled in dataSync)
//   - New release detected = milestone (handled in dataSync)
//   - These are REAL events from API data, not random spawns.
//
// Random spawns are kept ONLY for:
//   - Minor positive events (brand deals, collabs) that aren't detectable from APIs
//   - Much lower spawn rate than before
//
// NOTE: Controversy factor has been removed entirely.
//   Price drops come naturally from declining content performance,
//   engagement drops, and user sell pressure — not synthetic negative events.

/**
 * No random event spawning.
 * Events come ONLY from real data: dataSync detects viral videos, new releases,
 * match results, etc. and adds them to activeEvents.
 * No dice rolls. No fake "brand deal" or "collab" events.
 */
export function maybeSpawnEvent(creator, eventTypes) {
  return null;
}

// ═══════════════════════════════════════════════════════════════════════════════
// CORE PRICING — The new pipeline
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Calculate the market price for a single creator.
 *
 * NEW PIPELINE:
 *   1. Normalize all platform data → 0-1 scores
 *   2. Compute unified Attention Score (0-1)
 *   3. Compute Attention Momentum (delta between ticks)
 *   4. Compute Event Impact (with 0.9x decay)
 *   5. Compute Stability factor (log followers)
 *   6. Combine: basePrice * attentionMultiplier * (1 + momentum + events) * demand / stability
 *   7. Apply noise + smoothing
 */
export function calculatePrice(creator, allCreators, demandData, eventTypes) {
  const assetType = creator.assetType || 'creator';
  const category = creator.category || '_default';

  // ── 1. ATTENTION SCORE (0-1) ─────────────────────────────────────────────
  const hasPlatformData = creator.platforms && Object.keys(creator.platforms).some(k => {
    const p = creator.platforms[k];
    return p && (p.followers > 0 || p.engagement > 0 || p.viewCount > 0);
  });
  const attentionScore = hasPlatformData ? computeAttentionScore(creator) : 0.2;

  // ── 2. ATTENTION MOMENTUM ────────────────────────────────────────────────
  const { momentum: attMomentum, smoothedScore } = updateAttentionMomentum(creator.id, attentionScore);
  const momentumImpact = hasPlatformData ? clamp(attMomentum * 50, -0.05, 0.05) : 0;

  // ── 3. EVENT IMPACT (decaying) ───────────────────────────────────────────
  const { totalImpact: eventImpact } = calculateEventImpact(
    creator.activeEvents || [], eventTypes || {}
  );

  // ── 4. STABILITY ─────────────────────────────────────────────────────────
  const stability = computeStability(creator.totalFollowers || 0);

  // ── 5. DEMAND PRESSURE (UI only — actual price driven by AMM below) ──────
  const demand = demandData[creator.id] || { buyVolume: 0, sellVolume: 0 };
  const pressure = computeDemandPressure(demand.buyVolume, demand.sellVolume);
  demandPressureState.set(creator.id, pressure);

  // ── 6. ATTENTION MULTIPLIER ──────────────────────────────────────────────
  // Map attention score (0-1) to price multiplier (0.5-3.0)
  // Score 0.0 → multiplier 0.5 (creator is dead)
  // Score 0.5 → multiplier 1.0 (average, price = basePrice)
  // Score 1.0 → multiplier 3.0 (maximum hype)
  const attentionMultiplier = 0.5 + smoothedScore * 2.5;

  // ── 7. TYPE-SPECIFIC EVENT WEIGHTING ─────────────────────────────────────
  const eventWeights = { creator: 0.15, actor: 0.55, athlete: 0.50 };
  const eventWeight = eventWeights[assetType] || 0.15;

  // ── 8. FUNDAMENTAL PRICE (attention + events) ────────────────────────────
  const attentionPortion = (1 - eventWeight) * attentionMultiplier;
  const eventPortion = eventWeight * (1 + eventImpact * 3);

  // Fundamental = what the price would be with zero trading activity
  const fundamentalPrice = creator.basePrice * (attentionPortion + eventPortion);

  // ── 9. AMM POOL (trading pressure → real price impact) ───────────────────
  // IMPORTANT: Initialize pool at current DISPLAY price, not at fundamental.
  // If pool started at fundamental (e.g. 99) while display is at 48→EMA→83,
  // there would be a 16-point gap — and any tick would lurch the display 30%
  // closer to the pool, making a $50 buy look like it caused a 3-coin jump.
  // By seeding the pool at the display price, pool and display stay in sync.
  // The pool then reverts 1.2%/tick toward fundamental (arbitrage pressure).
  if (!ammPoolState.has(creator.id)) {
    const initPrice = (creator.price && isFinite(creator.price) && creator.price > 0)
      ? creator.price
      : (creator.basePrice || fundamentalPrice);
    const initLiquidity = computePoolLiquidity(creator.totalFollowers || 1_000_000);
    const xR = initLiquidity / initPrice;
    const yR = initLiquidity;
    ammPoolState.set(creator.id, { xReserve: xR, yReserve: yR, k: xR * yR });
  }
  revertPoolTowardFundamental(creator.id, fundamentalPrice, creator.totalFollowers);
  const ammRatio = getAMMPriceRatio(creator.id, fundamentalPrice, creator.totalFollowers);

  // ── 10. COMBINE: fundamental × AMM ratio × momentum ─────────────────────
  let rawPrice = fundamentalPrice * ammRatio;

  // Momentum from attention changes (±5%)
  const stabilizedMomentum = applyStability(momentumImpact, stability);
  rawPrice *= (1 + stabilizedMomentum);

  // ── 11. NO RANDOM NOISE ─────────────────────────────────────────────────
  // Price ONLY moves when there's a reason:
  //   - Data sync brings new platform numbers (attention score changes)
  //   - User buys or sells (demand pressure changes)
  //   - Events fire (viral video, match result, new release)
  //
  // Between these triggers, price stays stable. No fake "market microstructure".
  // This is a creator stock market, not a forex simulator.

  rawPrice = Math.max(rawPrice, 0.01);

  const socialMultiplier = attentionMultiplier;
  const demandMultiplier = ammRatio;

  return { price: rawPrice, socialMultiplier, demandMultiplier, ammRatio, eventImpact, attentionScore, stability, attMomentum, contentPerformance: creator._contentPerformance || 0 };
}

// ── Buy/Sell Price ───────────────────────────────────────────────────────────

export function getBuyPrice(marketPrice, options) {
  const baseAsk = marketPrice * (1 + SPREAD / 2);
  if (!options?.creatorId || !options?.tradeSize) return baseAsk;
  const mc = options.marketCap || marketPrice * 1000000;
  const { slippage } = simulateOrderBookSlippage(options.creatorId, marketPrice, mc, options.tradeSize, 'buy');
  return baseAsk * (1 + slippage);
}

export function getSellPrice(marketPrice, options) {
  const baseBid = marketPrice * (1 - SPREAD / 2);
  if (!options?.creatorId || !options?.tradeSize) return baseBid;
  const mc = options.marketCap || marketPrice * 1000000;
  const { slippage } = simulateOrderBookSlippage(options.creatorId, marketPrice, mc, options.tradeSize, 'sell');
  return baseBid * (1 - slippage);
}

// ═══════════════════════════════════════════════════════════════════════════════
// TICK UPDATE — called every 3 seconds
// ═══════════════════════════════════════════════════════════════════════════════

export function updateCreatorPrices(creators, demandData, eventTypes) {
  // 1. Decay demand
  const updatedDemandData = { ...demandData };
  for (const id of Object.keys(updatedDemandData)) {
    const d = updatedDemandData[id];
    updatedDemandData[id] = { buyVolume: d.buyVolume * DEMAND_DECAY, sellVolume: d.sellVolume * DEMAND_DECAY };
  }

  // 2. Update each creator
  const updatedCreators = creators.map((creator) => {
    const newGrowthRate = creator.growthRate || 0;

    // Event lifecycle (with 0.9x multiplicative decay)
    const { decayedEvents } = calculateEventImpact(creator.activeEvents || [], eventTypes || {});
    const newEvent = maybeSpawnEvent({ ...creator, activeEvents: decayedEvents }, eventTypes || {});
    const activeEvents = newEvent ? [...decayedEvents, newEvent] : decayedEvents;

    // Track previous content performance for engagement drop detection
    const updatedCreator = {
      ...creator,
      growthRate: newGrowthRate,
      activeEvents,
      _prevContentPerformance: creator._contentPerformance || 0,
    };

    // Core price calculation (new pipeline)
    const { price: rawPrice, socialMultiplier, demandMultiplier, eventImpact, attentionScore, stability, attMomentum } = calculatePrice(
      updatedCreator, creators, updatedDemandData, eventTypes
    );

    const previousPrice = creator.price || creator.basePrice;

    // Price Memory (EMA smoothing — converges to rawPrice, doesn't drift)
    const memoriedPrice = applyPriceMemory(creator.id, rawPrice);

    // Skip price momentum feedback — it amplified noise into fake trends.
    // Real momentum comes from attention momentum (data-driven), not price-chasing-price.
    let adjustedPrice = memoriedPrice;

    // Mean Reversion
    adjustedPrice = applyMeanReversion(adjustedPrice, updatedCreator.basePrice);

    // Circuit Breaker
    const { price: finalPrice, circuitBreakerTriggered } = applyCircuitBreaker(previousPrice, adjustedPrice);

    // Update volatility
    const totalVolume = (updatedDemandData[creator.id]?.buyVolume || 0) + (updatedDemandData[creator.id]?.sellVolume || 0);
    const currentVolatility = updateVolatility(creator.id, finalPrice, 1 + totalVolume / 1000);

    // Regenerate order book
    initOrderBook(creator.id, finalPrice, finalPrice * (creator.totalSupply || 1000000));

    // 24h change
    const change24h = ((finalPrice - updatedCreator.basePrice) / updatedCreator.basePrice) * 100;

    // Demand pressure for UI
    const demandPressure = getDemandPressure(creator.id);
    const { dominantEvent } = calculateEventImpact(activeEvents, eventTypes || {});

    // ── ATTENTION INSIGHTS (for UI) ──────────────────────────────────────
    // These power the "story" indicators: 📈 Growth, 🔥 Engagement, etc.
    const platformScores = normalizePlatformScores(updatedCreator.platforms);

    return {
      ...updatedCreator,
      price: finalPrice,
      socialMultiplier,
      demandMultiplier,
      eventImpact: eventImpact || 0,
      dominantEvent,
      change24h,
      volatility: currentVolatility,
      momentum: getMomentum(creator.id),
      demandPressure,
      circuitBreakerTriggered,
      // ── Attention metrics for UI ──
      attentionScore,
      attentionMomentum: attMomentum,
      stability,
      platformScores,   // { youtube: 0.7, instagram: 0.8, ... } — all 0-1
      contentPerformance: updatedCreator._contentPerformance || 0, // 0-1 content quality
    };
  });

  return { updatedCreators, updatedDemandData };
}

// ── State Management ─────────────────────────────────────────────────────────

export function resetEngineState() {
  volatilityState.clear();
  momentumState.clear();
  orderBookState.clear();
  priceMemoryState.clear();
  demandPressureState.clear();
  attentionState.clear();
  ammPoolState.clear();
}

export function getCreatorEngineState(creatorId) {
  return {
    volatility: getVolatility(creatorId),
    momentum: getMomentum(creatorId),
    attention: getAttentionState(creatorId),
    demandPressure: getDemandPressure(creatorId),
    hasOrderBook: orderBookState.has(creatorId),
  };
}
