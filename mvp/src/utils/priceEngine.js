/**
 * priceEngine.js — Real Attention Markets v3
 * ═════════════════════════════════════════════════════════════════════════════
 *
 * 5-LAYER PIPELINE (layers 1-4 live in utils/attention.js, layer 5 is here):
 *
 *   L1: Per-platform attention flow A_p (rate, not stock)
 *   L2: Archetype-weighted fusion + cross-platform rank-discount dedup
 *   L3: Modifiers — velocity (24h vs 7d baseline), freshness (item-pulse, age-agnostic),
 *       silence-decay (archetype halflife, sports-protected), events (auto + admin)
 *   L4: rawScore = log(totalAttention) × Π modifiers
 *       normalized = clamp(rawScore / live_p95, 0, 1)
 *       anchor = priceCurve(normalized)  →  50 × (1 - exp(-2.4 × normalized))
 *
 *   L5 (this file): AMM
 *       - Pool depth scales 1k → 10k shares with normalized_score
 *       - Pool seeded at anchor on first encounter
 *       - Each tick: revert toward anchor + Ornstein-Uhlenbeck micro-walk
 *       - Market-belief feedback: if AMM 24h mean diverges >15% from anchor,
 *         nudge anchor 5% toward AMM (traders push the truth a little)
 *
 * No floor: prices CAN go to 0 if attention dies. No basePrice. No mean-revert
 * to a hardcoded base. The only "fundamental" is real attention right now.
 */

import {
  computeAnchor,
  computeTotalAttention,
  refreshLivePercentile,
  inferArchetype,
} from './attention.js';

// ── Public Constants ─────────────────────────────────────────────────────────
export const SPREAD = 0.04;
export const AMM_FEE = 0.003;

// ── AMM Tuning ──────────────────────────────────────────────────────────────
const AMM_POOL_BASE_SHARES = 1_000;          // floor pool depth (shares)
const AMM_POOL_MAX_SHARES = 10_000;          // cap pool depth at top creators
const AMM_REVERSION_RATE = 0.05;             // 5% revert toward anchor per tick (~ tick = 3s)
const OU_THETA = 0.05;                       // OU mean-reversion strength per tick
const OU_BASE_SIGMA = 0.005;                 // base volatility (5% of anchor at score=0)
const FEEDBACK_THRESHOLD = 0.15;             // 15% AMM/anchor divergence triggers belief feedback
const FEEDBACK_NUDGE = 0.05;                 // anchor moves 5% toward AMM mean
const FEEDBACK_WINDOW_TICKS = 24 * 60 * 20;  // ~24h at 3s tick
const DEMAND_DECAY = 0.95;

// ── Per-Creator State ────────────────────────────────────────────────────────
const ammPoolState = new Map();              // creatorId → { xReserve, yReserve, k, anchorAdj, history }
const demandPressureState = new Map();
const lastAnchorState = new Map();           // creatorId → last computed anchor
const sessionStartPriceState = new Map();    // creatorId → first-seen price (for sessionChange)

export function resetEngineState() {
  ammPoolState.clear();
  demandPressureState.clear();
  lastAnchorState.clear();
  sessionStartPriceState.clear();
}

// ── Helpers ──────────────────────────────────────────────────────────────────
const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
function gaussian() {
  const u1 = Math.random() || 1e-10;
  const u2 = Math.random();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

function poolDepthFromScore(normalized) {
  // 1k shares at score 0, 10k at score 1.0, exponential between
  return AMM_POOL_BASE_SHARES + (AMM_POOL_MAX_SHARES - AMM_POOL_BASE_SHARES) * Math.pow(clamp(normalized, 0, 1), 1.4);
}

function getOrInitPool(creatorId, anchorPrice, normalized) {
  if (!ammPoolState.has(creatorId)) {
    const p = Math.max(0.01, anchorPrice || 0.01);
    const xReserve = poolDepthFromScore(normalized || 0);
    const yReserve = xReserve * p;
    ammPoolState.set(creatorId, {
      xReserve, yReserve, k: xReserve * yReserve,
      anchorAdj: 1.0,        // multiplier on next-tick anchor (market belief feedback)
      history: [],           // recent pool prices for feedback calc
    });
  }
  return ammPoolState.get(creatorId);
}

function poolPrice(pool) { return pool.yReserve / pool.xReserve; }

// ── AMM Trades (used by Trade page) ──────────────────────────────────────────
export function applyAMMTrade(creatorId, amount, isBuy, fundamentalPrice, totalFollowers) {
  const pool = getOrInitPool(creatorId, fundamentalPrice, lastAnchorState.has(creatorId) ? Math.min(1, lastAnchorState.get(creatorId) / 50) : 0.3);
  const prePrice = poolPrice(pool);
  if (isBuy) {
    const afterFee = amount * (1 - AMM_FEE);
    const newY = pool.yReserve + afterFee;
    const newX = pool.k / newY;
    const sharesOut = pool.xReserve - newX;
    if (sharesOut <= 0 || !isFinite(sharesOut)) return { sharesOut: amount / Math.max(0.01, prePrice), effectivePrice: prePrice, priceImpact: 0, newPoolPrice: prePrice };
    pool.xReserve = newX; pool.yReserve = newY;
    return { sharesOut, effectivePrice: amount / sharesOut, priceImpact: (poolPrice(pool) - prePrice) / prePrice, newPoolPrice: poolPrice(pool) };
  } else {
    const afterFee = amount * (1 - AMM_FEE);
    const newX = pool.xReserve + afterFee;
    const newY = pool.k / newX;
    const amountOut = pool.yReserve - newY;
    if (amountOut <= 0 || !isFinite(amountOut)) return { amountOut: amount * prePrice * (1 - AMM_FEE), effectivePrice: prePrice * (1 - AMM_FEE), priceImpact: 0, newPoolPrice: prePrice };
    pool.xReserve = newX; pool.yReserve = newY;
    return { amountOut, effectivePrice: amountOut / amount, priceImpact: (poolPrice(pool) - prePrice) / prePrice, newPoolPrice: poolPrice(pool) };
  }
}

export function previewAMMTrade(creatorId, amount, isBuy, fundamentalPrice, totalFollowers) {
  const pool = getOrInitPool(creatorId, fundamentalPrice, lastAnchorState.has(creatorId) ? Math.min(1, lastAnchorState.get(creatorId) / 50) : 0.3);
  const prePrice = poolPrice(pool);
  if (isBuy) {
    const afterFee = amount * (1 - AMM_FEE);
    const newY = pool.yReserve + afterFee;
    const newX = pool.k / newY;
    const sharesOut = pool.xReserve - newX;
    if (sharesOut <= 0 || !isFinite(sharesOut)) return { sharesOut: amount / Math.max(0.01, prePrice), effectivePrice: prePrice, priceImpact: 0 };
    return { sharesOut, effectivePrice: amount / sharesOut, priceImpact: ((newY / newX) - prePrice) / prePrice };
  } else {
    const afterFee = amount * (1 - AMM_FEE);
    const newX = pool.xReserve + afterFee;
    const newY = pool.k / newX;
    const amountOut = pool.yReserve - newY;
    if (amountOut <= 0 || !isFinite(amountOut)) return { amountOut: amount * prePrice * (1 - AMM_FEE), effectivePrice: prePrice * (1 - AMM_FEE), priceImpact: 0 };
    return { amountOut, effectivePrice: amountOut / amount, priceImpact: ((newY / newX) - prePrice) / prePrice };
  }
}

// ── Buy/Sell Price (UI quotes — spread only, AMM does the real impact) ──────
export function getBuyPrice(marketPrice) { return marketPrice * (1 + SPREAD / 2); }
export function getSellPrice(marketPrice) { return marketPrice * (1 - SPREAD / 2); }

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

// ── Anchor + Pool tick ───────────────────────────────────────────────────────
function tickPool(creator, anchor, normalized) {
  const pool = getOrInitPool(creator.id, anchor, normalized);
  // 1) Resize pool if normalized changed (creator's audience grew/shrank)
  const targetX = poolDepthFromScore(normalized);
  if (Math.abs(targetX - pool.xReserve) / pool.xReserve > 0.5) {
    // Big rescale — preserve current pool price
    const cur = poolPrice(pool);
    pool.xReserve = targetX;
    pool.yReserve = targetX * cur;
    pool.k = pool.xReserve * pool.yReserve;
  }
  // 2) Anchor adjustment from market belief feedback
  const adjustedAnchor = anchor * (pool.anchorAdj || 1.0);
  // 3) Revert toward adjusted anchor
  const cur = poolPrice(pool);
  const reverted = cur + (adjustedAnchor - cur) * AMM_REVERSION_RATE;
  // 4) OU micro-walk: σ shrinks as score grows (whales are calm, microcaps wild)
  const sigma = OU_BASE_SIGMA * (1 - clamp(normalized, 0, 1) * 0.7) * Math.max(0.5, adjustedAnchor);
  const noise = sigma * gaussian();
  const ouStep = -OU_THETA * (cur - reverted) + noise;
  let nextPrice = Math.max(0.001, reverted + ouStep);
  // 5) Apply to pool by adjusting reserves on constant k
  pool.xReserve = Math.sqrt(pool.k / nextPrice);
  pool.yReserve = Math.sqrt(pool.k * nextPrice);
  // 6) Track history & feedback
  pool.history.push(nextPrice);
  if (pool.history.length > FEEDBACK_WINDOW_TICKS) pool.history.shift();
  if (pool.history.length >= 200) {
    const avg = pool.history.reduce((a, b) => a + b, 0) / pool.history.length;
    const div = (avg - adjustedAnchor) / Math.max(0.01, adjustedAnchor);
    if (Math.abs(div) > FEEDBACK_THRESHOLD) {
      pool.anchorAdj = clamp((pool.anchorAdj || 1.0) * (1 + Math.sign(div) * FEEDBACK_NUDGE), 0.5, 2.0);
    }
  }
  return nextPrice;
}

// ── Main Tick ────────────────────────────────────────────────────────────────
export function updateCreatorPrices(creators, demandData, eventTypes) {
  // 1) Decay demand
  const updatedDemandData = { ...demandData };
  for (const id of Object.keys(updatedDemandData)) {
    const d = updatedDemandData[id];
    updatedDemandData[id] = { buyVolume: d.buyVolume * DEMAND_DECAY, sellVolume: d.sellVolume * DEMAND_DECAY };
  }

  // 2) First pass: compute true rawScore (with modifiers) for live p95
  const enriched = creators.map(c => {
    const ctx = {
      attentionSeries: c._attentionSeries || [],
      items: c._recentItems || [],
      hoursSinceLastPulse: c._hoursSinceLastPulse || 0,
      events: c.activeEvents || [],
    };
    const { totalAttention, rawScore, archetype } = computeAnchor(c, ctx);
    return { ...c, _totalAttention: totalAttention, _rawScore: rawScore, archetype };
  });
  refreshLivePercentile(enriched);

  // 3) Second pass: full anchor + AMM tick
  const updatedCreators = enriched.map(creator => {
    // Build context for modifiers
    const ctx = {
      attentionSeries: creator._attentionSeries || [],
      items: creator._recentItems || [],
      hoursSinceLastPulse: creator._hoursSinceLastPulse || 0,
      events: creator.activeEvents || [],
    };
    const { anchor, normalized, rawScore, totalAttention, archetype, modifiers } = computeAnchor(creator, ctx);
    lastAnchorState.set(creator.id, anchor);

    // Tick the AMM pool
    const price = tickPool(creator, anchor, normalized);

    // Demand pressure (UI)
    const demand = updatedDemandData[creator.id] || { buyVolume: 0, sellVolume: 0 };
    const pressure = computeDemandPressure(demand.buyVolume, demand.sellVolume);
    demandPressureState.set(creator.id, pressure);

    // Session change (% since user opened the app this session)
    if (!sessionStartPriceState.has(creator.id)) sessionStartPriceState.set(creator.id, price);
    const sessionStart = sessionStartPriceState.get(creator.id) || price;
    const sessionChange = sessionStart > 0 ? ((price - sessionStart) / sessionStart) * 100 : 0;

    return {
      ...creator,
      price,
      anchor,
      normalizedScore: normalized,
      rawScore,
      totalAttention,
      archetype,
      attentionScore: normalized,        // back-compat alias
      attentionModifiers: modifiers,
      sessionChange,
      change24h: sessionChange,          // back-compat alias for older UI consumers
      socialMultiplier: 1 + normalized * 2,
      demandMultiplier: anchor > 0 ? price / anchor : 1,
      demandPressure: pressure,
      eventImpact: (modifiers.events || 1) - 1,
      circuitBreakerTriggered: false,
      momentum: 0,
      attentionMomentum: 0,
      volatility: OU_BASE_SIGMA * (1 - normalized * 0.7),
      dominantEvent: (creator.activeEvents && creator.activeEvents[0]) || null,
    };
  });

  return { updatedCreators, updatedDemandData };
}

// ── Per-creator anchor (used after a single-creator sync or admin event) ────
export function recomputeAnchorOnly(creator) {
  const ctx = {
    attentionSeries: creator._attentionSeries || [],
    items: creator._recentItems || [],
    hoursSinceLastPulse: creator._hoursSinceLastPulse || 0,
    events: creator.activeEvents || [],
  };
  const result = computeAnchor(creator, ctx);
  lastAnchorState.set(creator.id, result.anchor);
  return result;
}

// ── Volatility/Momentum stubs (back-compat for UI) ──────────────────────────
export function getMomentum() { return 0; }
export function getVolatility() { return OU_BASE_SIGMA; }
