import { createContext, useContext, useReducer, useCallback, useRef, useEffect, useState } from 'react';
import { CREATORS, EVENT_TYPES, ASSET_TYPES } from '../data/creators';
import { updateCreatorPrices, getBuyPrice, getSellPrice, SPREAD, getDemandPressure, applyAMMTrade, resetEngineState } from '../utils/priceEngine';
import { syncAllData } from '../services/dataSync';
import { executeTrade, fetchPortfolio, fetchTransactions } from '../services/database';
import { useAuth } from '../hooks/useAuth';

function extractYouTubeId(raw) {
  if (!raw) return '';
  let val = raw.trim();
  if (val.startsWith('UC') && val.length >= 20) return val;
  val = val.replace(/^https?:\/\/(www\.)?youtube\.com\//, '');
  if (val.startsWith('channel/')) {
    const chId = val.replace('channel/', '').split('/')[0].split('?')[0];
    if (chId.startsWith('UC')) return chId;
    return '';
  }
  if (val.startsWith('c/') || val.startsWith('user/')) {
    return '';
  }
  val = val.replace(/^@/, '').split('/')[0].split('?')[0];
  if (!val) return '';
  return `@${val}`;
}

function extractHandle(url, domain) {
  if (!url) return '';
  let h = url.trim();
  const patterns = [
    new RegExp(`^https?://(www\\.)?${domain}/`),
    new RegExp(`^https?://(open\\.)?${domain}/artist/`),
  ];
  for (const p of patterns) h = h.replace(p, '');
  h = h.replace(/^@/, '').split('/')[0].split('?')[0];
  return h;
}

function deriveApiIds(creator) {
  const apiIds = { ...(creator.apiIds || {}) };
  if (!apiIds.youtube && creator.social_youtube) {
    const ytId = extractYouTubeId(creator.social_youtube);
    if (ytId) apiIds.youtube = ytId;
  }
  if (!apiIds.spotify && creator.social_spotify) {
    apiIds.spotify = extractHandle(creator.social_spotify, 'spotify\\.com') || creator.social_spotify.trim();
  }
  if (!apiIds.tiktok && creator.social_tiktok) {
    apiIds.tiktok = extractHandle(creator.social_tiktok, 'tiktok\\.com');
  }
  if (!apiIds.twitch && creator.social_twitch) {
    apiIds.twitch = extractHandle(creator.social_twitch, 'twitch\\.tv');
  }
  if (!apiIds.instagram && creator.social_instagram) {
    apiIds.instagram = extractHandle(creator.social_instagram, 'instagram\\.com');
  }
  return apiIds;
}

// Compute average engagement rate from platforms object
function avgEngagement(platforms) {
  const rates = Object.values(platforms || {})
    .filter(Boolean)
    .map((p) => p.engagement || 0);
  if (rates.length === 0) return 0;
  return (rates.reduce((s, r) => s + r, 0) / rates.length) / 100;
}

// Initialize a creator with computed fields. Price starts at 0 — engine
// will compute the real anchor from attention data on first tick.
function initCreator(c) {
  const seed = c.price || 0;
  return {
    ...c,
    price: seed,
    prevPrice: seed,
    priceHistory: [seed],
    priceHistoryTs: [Date.now()],
    sessionChange: 0,
    change24h: 0,
    avgEngagementRate: avgEngagement(c.platforms),
    socialMultiplier: 1,
    demandMultiplier: 1,
    activeEvents: c.activeEvents || [],
  };
}

// Initialize creators with computed fields
const initCreators = () => CREATORS.map(initCreator);

const initialState = {
  creators: initCreators(),
  balance: 1000,       // Starting balance: 1000 coins
  portfolio: [],
  transactions: [],
  notifications: [],
  demandData: {},
  dbLoaded: false,
};

function reducer(state, action) {
  switch (action.type) {
    case 'LOAD_FROM_DB': {
      return {
        ...state,
        balance: action.balance ?? state.balance,
        portfolio: action.portfolio ?? state.portfolio,
        transactions: action.transactions ?? state.transactions,
        dbLoaded: true,
      };
    }

    case 'LOAD_CREATORS_FROM_DB': {
      const dbCreators = action.creators || [];
      const merged = dbCreators.map(db => {
        const rawApiIds = typeof db.api_ids === 'string' ? JSON.parse(db.api_ids || '{}') : (db.api_ids || {});
        const parsedPlatforms = typeof db.platforms === 'string' ? JSON.parse(db.platforms || '{}') : (db.platforms || {});
        const totalFollowers = Object.values(parsedPlatforms).reduce((sum, p) => sum + (p?.followers || 0), 0) || parseInt(db.total_followers, 10) || 0;
        const creatorObj = {
          ...db,
          assetType: db.asset_type || 'creator',
          archetype: db.archetype || null,
          bannerUrl: db.banner || null,
          bannerGradient: db.banner_gradient || null,
          platforms: parsedPlatforms,
          apiIds: rawApiIds,
          totalFollowers,
          activeEvents: [],
          growthRate: db.growth_rate != null ? parseFloat(db.growth_rate) : 0.01,
          verified: db.verified ?? true,
        };
        creatorObj.apiIds = deriveApiIds(creatorObj);
        return initCreator(creatorObj);
      });

      return { ...state, creators: merged };
    }

    case 'BUY': {
      const { creatorId, amount, shares, buyPrice } = action;
      const creator = state.creators.find((c) => c.id === creatorId);
      if (!creator) return state;

      const existing = state.portfolio.find((p) => p.creatorId === creatorId);

      let portfolio;
      if (existing) {
        const totalShares = existing.shares + shares;
        const totalCost = existing.shares * existing.avgBuyPrice + amount;
        portfolio = state.portfolio.map((p) =>
          p.creatorId === creatorId
            ? { ...p, shares: totalShares, avgBuyPrice: totalCost / totalShares }
            : p
        );
      } else {
        portfolio = [...state.portfolio, { creatorId, shares, avgBuyPrice: buyPrice }];
      }

      const prevDemand = state.demandData[creatorId] || { buyVolume: 0, sellVolume: 0 };
      const demandData = {
        ...state.demandData,
        [creatorId]: { ...prevDemand, buyVolume: prevDemand.buyVolume + amount },
      };

      const tx = {
        id: Date.now().toString(),
        creatorId,
        type: 'BUY',
        shares,
        price: buyPrice,
        total: amount,
        timestamp: Date.now(),
      };

      const notification = {
        id: Date.now().toString() + '_n',
        type: 'trade',
        message: `Bought ${amount.toFixed(0)} PC of ${creator.name} at ${buyPrice.toFixed(2)} (incl. 2% spread)`,
        timestamp: Date.now(),
        read: false,
      };

      return {
        ...state,
        balance: state.balance - amount,
        portfolio,
        demandData,
        transactions: [tx, ...state.transactions],
        notifications: [notification, ...state.notifications],
      };
    }

    case 'SELL': {
      const { creatorId, sharesToSell, sellPrice, total } = action;
      const creator = state.creators.find((c) => c.id === creatorId);
      if (!creator) return state;

      const holding = state.portfolio.find((p) => p.creatorId === creatorId);
      if (!holding) return state;

      const remainingShares = holding.shares - sharesToSell;

      const portfolio =
        remainingShares < 0.0001
          ? state.portfolio.filter((p) => p.creatorId !== creatorId)
          : state.portfolio.map((p) =>
              p.creatorId === creatorId ? { ...p, shares: remainingShares } : p
            );

      const prevDemand = state.demandData[creatorId] || { buyVolume: 0, sellVolume: 0 };
      const demandData = {
        ...state.demandData,
        [creatorId]: { ...prevDemand, sellVolume: prevDemand.sellVolume + total },
      };

      const tx = {
        id: Date.now().toString(),
        creatorId,
        type: 'SELL',
        shares: sharesToSell,
        price: sellPrice,
        total,
        timestamp: Date.now(),
      };

      const notification = {
        id: Date.now().toString() + '_n',
        type: 'trade',
        message: `Sold ${total.toFixed(0)} PC of ${creator.name} at ${sellPrice.toFixed(2)} (incl. 2% spread)`,
        timestamp: Date.now(),
        read: false,
      };

      return {
        ...state,
        balance: state.balance + total,
        portfolio,
        demandData,
        transactions: [tx, ...state.transactions],
        notifications: [notification, ...state.notifications],
      };
    }

    case 'UPDATE_BALANCE': {
      return { ...state, balance: action.balance };
    }

    case 'SET_PRICES': {
      // Load last-known prices from the server to resume from where we left off
      const serverPrices = action.prices || {};
      const now = Date.now();
      const creators = state.creators.map((c) => {
        const saved = serverPrices[c.id];
        if (!saved || !isFinite(saved) || saved <= 0) return c;
        return {
          ...c,
          price: saved,
          prevPrice: saved,
          priceHistory: [...(c.priceHistory || [c.basePrice]).slice(-299), saved],
          priceHistoryTs: [...(c.priceHistoryTs || [now]).slice(-299), now],
        };
      });
      return { ...state, creators };
    }

    case 'UPDATE_PRICES': {
      const { updatedCreators, updatedDemandData } = updateCreatorPrices(
        state.creators,
        state.demandData,
        EVENT_TYPES
      );
      const now = Date.now();

      const creators = updatedCreators.map((c) => {
        const oldCreator = state.creators.find((sc) => sc.id === c.id);
        const oldHistory = oldCreator?.priceHistory || [];
        const oldTs = oldCreator?.priceHistoryTs || [];
        const newHistory = [...oldHistory.slice(-299), c.price];
        const newTs = [...oldTs.slice(-299), now];
        // sessionChange = % from the first price seen this session ("since you opened the app")
        const firstPrice = oldHistory.length > 0 && oldHistory[0] > 0 ? oldHistory[0] : c.price;
        const sessionChange = firstPrice > 0 ? ((c.price - firstPrice) / firstPrice) * 100 : 0;
        return {
          ...c,
          sessionChange,
          change24h: sessionChange,
          prevPrice: oldCreator?.price || c.price,
          priceHistory: newHistory,
          priceHistoryTs: newTs,
        };
      });

      return { ...state, creators, demandData: updatedDemandData };
    }

    case 'MARK_NOTIFICATIONS_READ':
      return { ...state, notifications: state.notifications.map((n) => ({ ...n, read: true })) };

    case 'CLEAR_NOTIFICATIONS':
      return { ...state, notifications: [] };

    case 'ADD_NOTIFICATION':
      return { ...state, notifications: [action.notification, ...state.notifications] };

    case 'SYNC_DATA': {
      const synced = action.updatedCreators;
      const creators = state.creators.map((existing) => {
        const fresh = synced.find((s) => s.id === existing.id);
        if (!fresh) return existing;
        return {
          ...existing,
          platforms: fresh.platforms,
          totalFollowers: fresh.totalFollowers,
          growthRate: fresh.growthRate,
          activeEvents: fresh.activeEvents,
          _sportsData: fresh._sportsData,
          _playerPerformance: fresh._playerPerformance,
          _ytContentPerformance: fresh._ytContentPerformance,
          _spotifyContentPerformance: fresh._spotifyContentPerformance,
          _tiktokContentPerformance: fresh._tiktokContentPerformance,
          _igContentPerformance: fresh._igContentPerformance,
          _sportsContentPerformance: fresh._sportsContentPerformance,
          _contentPerformance: fresh._contentPerformance,
        };
      });
      return { ...state, creators, lastSyncAt: Date.now() };
    }

    // ── Admin: Add creator ──
    case 'ADD_CREATOR': {
      const exists = state.creators.find(c => c.id === action.creator.id);
      if (exists) return state;
      const creatorData = {
        ...action.creator,
        assetType: action.creator.assetType || action.creator.asset_type || 'creator',
        archetype: action.creator.archetype || null,
        platforms: typeof action.creator.platforms === 'string' ? JSON.parse(action.creator.platforms || '{}') : (action.creator.platforms || {}),
        apiIds: typeof action.creator.api_ids === 'string' ? JSON.parse(action.creator.api_ids || '{}') : (action.creator.api_ids || {}),
        activeEvents: [],
        growthRate: action.creator.growth_rate || 0.01,
        verified: true,
      };
      creatorData.apiIds = deriveApiIds(creatorData);
      const newCreator = initCreator(creatorData);
      return { ...state, creators: [...state.creators, newCreator] };
    }

    // ── Admin: Remove creator ──
    case 'REMOVE_CREATOR': {
      return {
        ...state,
        creators: state.creators.filter(c => c.id !== action.creatorId),
        portfolio: state.portfolio.filter(p => p.creatorId !== action.creatorId),
      };
    }

    // ── Admin: Update creator ──
    case 'UPDATE_CREATOR': {
      return {
        ...state,
        creators: state.creators.map(c => {
          if (c.id !== action.creatorId) return c;
          return {
            ...c,
            name: action.data.name || c.name,
            handle: action.data.handle || c.handle,
            assetType: action.data.asset_type || c.assetType,
            category: action.data.category || c.category,
            description: action.data.description || c.description,
            avatar: action.data.avatar || c.avatar,
            bannerGradient: action.data.banner_gradient || c.bannerGradient,
            social_youtube: action.data.social_youtube ?? c.social_youtube,
            social_instagram: action.data.social_instagram ?? c.social_instagram,
            social_tiktok: action.data.social_tiktok ?? c.social_tiktok,
            social_twitch: action.data.social_twitch ?? c.social_twitch,
            social_spotify: action.data.social_spotify ?? c.social_spotify,
          };
        }),
      };
    }

    default:
      return state;
  }
}

const StoreContext = createContext();

export function StoreProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const intervalRef = useRef(null);
  const pricesLoadedRef = useRef(false);
  const creatorsRef = useRef(initialState.creators);
  const { user, refreshProfile } = useAuth();

  // ── Load creators + saved prices from DB on mount ──
  useEffect(() => {
    async function loadCreatorsAndPrices() {
      try {
        const [creatorsRes, pricesRes] = await Promise.all([
          fetch('/api/creators'),
          fetch('/api/prices'),
        ]);

        if (creatorsRes.ok) {
          const data = await creatorsRes.json();
          if (Array.isArray(data) && data.length > 0) {
            dispatch({ type: 'LOAD_CREATORS_FROM_DB', creators: data });
            console.log(`[Store] Loaded ${data.length} creators from DB`);
          }
        }

        if (pricesRes.ok) {
          const prices = await pricesRes.json();
          if (prices && Object.keys(prices).length > 0) {
            // Reset AMM pool state so pools re-initialize at the restored prices,
            // not at the basePrice that the first tick used before this load completed.
            resetEngineState();
            dispatch({ type: 'SET_PRICES', prices });
            console.log(`[Store] Restored ${Object.keys(prices).length} prices from DB`);
          }
        }
        // Mark prices as loaded — save interval won't run before this
        pricesLoadedRef.current = true;
      } catch (err) {
        console.warn('[Store] Could not load from DB, using seed data:', err.message);
      }
    }
    loadCreatorsAndPrices();
  }, []);

  // Keep creatorsRef current so the save interval always reads latest prices
  useEffect(() => {
    creatorsRef.current = state.creators;
  }, [state.creators]);

  // ── Persist prices to DB every 10 seconds ──
  // Uses a ref so the interval is set up ONCE and never reset by re-renders.
  // (Putting state.creators in deps caused the interval to reset every 3 s and never fire.)
  useEffect(() => {
    const savePrices = async () => {
      if (!pricesLoadedRef.current) return; // don't save until we've loaded from DB
      try {
        const priceMap = {};
        for (const c of creatorsRef.current) {
          if (c.price && isFinite(c.price) && c.price > 0) {
            priceMap[c.id] = c.price;
          }
        }
        if (Object.keys(priceMap).length === 0) return;
        await fetch('/api/prices', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(priceMap),
        });
      } catch (_) {}
    };

    const interval = setInterval(savePrices, 10_000);
    return () => clearInterval(interval);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Load portfolio & transactions from Supabase on mount ──
  useEffect(() => {
    if (!user?.id) return;

    async function loadFromDB() {
      try {
        const [portfolio, transactions] = await Promise.all([
          fetchPortfolio(user.id),
          fetchTransactions(user.id),
        ]);

        dispatch({
          type: 'LOAD_FROM_DB',
          balance: profile?.balance != null ? parseFloat(profile.balance) : undefined,
          portfolio,
          transactions,
        });
      } catch (err) {
        console.warn('[Store] Failed to load from DB:', err.message);
      }
    }

    loadFromDB();
  }, [user?.id]);

  // ── Sync balance from profile when it changes ──
  // Always sync from profile when available — don't gate on dbLoaded
  // This prevents balance from resetting to 1000 on page reloads
  const { profile } = useAuth();
  useEffect(() => {
    if (profile?.balance != null) {
      const dbBalance = parseFloat(profile.balance);
      if (!isNaN(dbBalance)) {
        dispatch({ type: 'UPDATE_BALANCE', balance: dbBalance });
      }
    }
  }, [profile?.balance]);

  // Price engine: update every 3 seconds, but wait until DB prices are loaded first
  // so the engine starts from restored prices, not base prices (prevents reload flash).
  useEffect(() => {
    let started = false;
    const start = () => {
      if (started) return;
      started = true;
      dispatch({ type: 'UPDATE_PRICES' });
      intervalRef.current = setInterval(() => {
        dispatch({ type: 'UPDATE_PRICES' });
      }, 3000);
    };

    // Poll until pricesLoadedRef is true, then kick off the engine
    const waitInterval = setInterval(() => {
      if (pricesLoadedRef.current) {
        clearInterval(waitInterval);
        start();
      }
    }, 50);

    // Fallback: start after 1.5s regardless (in case DB fetch is slow)
    const fallback = setTimeout(() => {
      clearInterval(waitInterval);
      start();
    }, 1500);

    return () => {
      clearInterval(waitInterval);
      clearTimeout(fallback);
      clearInterval(intervalRef.current);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Data sync: fetch real data from YouTube, Spotify, TheSportsDB
  const [syncStatus, setSyncStatus] = useState({ syncing: false, lastSync: null, error: null });

  useEffect(() => {
    let mounted = true;

    const doSync = async () => {
      if (!mounted) return;
      setSyncStatus((s) => ({ ...s, syncing: true }));
      try {
        const updated = await syncAllData(creatorsRef.current);
        if (mounted) {
          dispatch({ type: 'SYNC_DATA', updatedCreators: updated });
          setSyncStatus({ syncing: false, lastSync: Date.now(), error: null });

          try {
            const platformUpdates = updated
              .filter(c => c.platforms && Object.keys(c.platforms).length > 0)
              .map(c => ({ id: c.id, platforms: c.platforms, total_followers: c.totalFollowers || 0 }));
            if (platformUpdates.length > 0) {
              const token = localStorage.getItem('pc_token');
              if (token) {
                const syncRes = await fetch('/api/creators/sync-platforms', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                  body: JSON.stringify(platformUpdates),
                });
                if (!syncRes.ok) {
                  console.warn('[Store] Platform sync failed:', syncRes.status);
                }
              }
            }
          } catch (syncErr) {
            console.warn('[Store] Platform sync error:', syncErr.message);
          }

          try {
            const token = localStorage.getItem('pc_token');
            if (token) {
              const { computeAnchor } = await import('../utils/attention.js');
              const hourMs = 3600 * 1000;
              const snapshotHour = new Date(Math.floor(Date.now() / hourMs) * hourMs).toISOString();
              const snapshots = updated
                .filter(c => c.platforms && Object.keys(c.platforms).length > 0)
                .map(c => {
                  const ctx = {
                    attentionSeries: c._attentionSeries || [],
                    items: c._recentItems || [],
                    hoursSinceLastPulse: c._hoursSinceLastPulse || 0,
                    events: c.activeEvents || [],
                  };
                  const { totalAttention, breakdown, modifiers } = computeAnchor(c, ctx);
                  return {
                    creator_id: c.id,
                    snapshot_hour: snapshotHour,
                    total_attention: totalAttention,
                    per_platform: breakdown,
                    modifiers,
                  };
                });
              if (snapshots.length > 0) {
                await fetch('/api/creators/snapshots', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                  body: JSON.stringify(snapshots),
                }).catch(() => {});
              }
            }
          } catch (snapErr) {
            console.warn('[Store] Snapshot persist error:', snapErr.message);
          }
        }
      } catch (err) {
        console.warn('[Store] Data sync failed:', err);
        if (mounted) setSyncStatus((s) => ({ ...s, syncing: false, error: err.message }));
      }
    };

    const initialTimeout = setTimeout(doSync, 2000);
    const syncInterval = setInterval(doSync, 15 * 60 * 1000);

    return () => {
      mounted = false;
      clearTimeout(initialTimeout);
      clearInterval(syncInterval);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Generate market notifications occasionally
  useEffect(() => {
    const interval = setInterval(() => {
      const creators = state.creators;
      if (creators.length === 0) return;
      const random = creators[Math.floor(Math.random() * creators.length)];
      const messages = [
        `${random.name} just hit a new follower milestone!`,
        `${random.name} is trending on social media`,
        `Big move: ${random.name} ${random.change24h > 0 ? 'surging' : 'dipping'} ${Math.abs(random.change24h).toFixed(1)}%`,
        `${random.name} engagement rate spiking across platforms`,
        `Whale alert: Large position opened in ${random.name}`,
      ];
      dispatch({
        type: 'ADD_NOTIFICATION',
        notification: {
          id: Date.now().toString(),
          type: 'market',
          creatorId: random.id,
          message: messages[Math.floor(Math.random() * messages.length)],
          timestamp: Date.now(),
          read: false,
        },
      });
    }, 15000);
    return () => clearInterval(interval);
  }, [state.creators]);

  // ── BUY — AMM constant-product execution, then persists to DB ──
  const buy = useCallback(async (creatorId, amount) => {
    const creator = state.creators.find((c) => c.id === creatorId);
    if (!creator || amount <= 0 || amount > state.balance) return;

    // Execute through AMM pool: adds liquidity, computes slippage, moves pool price
    const { sharesOut, effectivePrice } = applyAMMTrade(
      creatorId, amount, true, creator.price, creator.totalFollowers
    );
    const shares = sharesOut;
    const buyPrice = effectivePrice;

    dispatch({ type: 'BUY', creatorId, amount, shares, buyPrice });
    // Do NOT dispatch UPDATE_PRICES here — the natural 3-second tick handles it.
    // Firing an extra tick right after a trade would lurch the price toward the
    // attention-score fundamental regardless of the AMM impact, making tiny buys
    // look like they caused large price moves. The AMM pool is already updated
    // by applyAMMTrade above; the next tick will reflect the correct pool price.

    if (user?.id) {
      try {
        const result = await executeTrade({
          userId: user.id,
          creatorId,
          type: 'BUY',
          shares,
          price: buyPrice,
          total: amount,
        });
        if (result.balance != null) {
          dispatch({ type: 'UPDATE_BALANCE', balance: parseFloat(result.balance) });
        }
        // Refresh profile to keep balance in sync with DB
        refreshProfile().catch(() => {});
      } catch (err) {
        console.error('[Store] Buy failed to persist:', err.message);
        // Still refresh profile to get authoritative balance
        refreshProfile().catch(() => {});
      }
    }
  }, [state.creators, state.balance, user?.id, refreshProfile]);

  // ── SELL — AMM constant-product execution, then persists to DB ──
  const sell = useCallback(async (creatorId, sharesToSell) => {
    const creator = state.creators.find((c) => c.id === creatorId);
    const holding = state.portfolio.find((p) => p.creatorId === creatorId);
    if (!creator || !holding || sharesToSell <= 0 || sharesToSell > holding.shares) return;

    // Execute through AMM pool: removes liquidity, computes slippage, moves pool price down
    const { amountOut, effectivePrice } = applyAMMTrade(
      creatorId, sharesToSell, false, creator.price, creator.totalFollowers
    );
    const sellPrice = effectivePrice;
    const total = amountOut;

    dispatch({ type: 'SELL', creatorId, sharesToSell, sellPrice, total });
    // Do NOT dispatch UPDATE_PRICES — same reason as buy: let the natural tick handle it.

    if (user?.id) {
      try {
        const result = await executeTrade({
          userId: user.id,
          creatorId,
          type: 'SELL',
          shares: sharesToSell,
          price: sellPrice,
          total,
        });
        if (result.balance != null) {
          dispatch({ type: 'UPDATE_BALANCE', balance: parseFloat(result.balance) });
        }
        // Refresh profile to keep balance in sync with DB
        refreshProfile().catch(() => {});
      } catch (err) {
        console.error('[Store] Sell failed to persist:', err.message);
        refreshProfile().catch(() => {});
      }
    }
  }, [state.creators, state.portfolio, user?.id, refreshProfile]);

  const markNotificationsRead = useCallback(() => {
    dispatch({ type: 'MARK_NOTIFICATIONS_READ' });
  }, []);

  const clearNotifications = useCallback(() => {
    dispatch({ type: 'CLEAR_NOTIFICATIONS' });
  }, []);

  // ── Admin: creator management ──
  const addCreatorToStore = useCallback((creatorData) => {
    dispatch({ type: 'ADD_CREATOR', creator: creatorData });
  }, []);

  const removeCreatorFromStore = useCallback((creatorId) => {
    dispatch({ type: 'REMOVE_CREATOR', creatorId });
  }, []);

  const updateCreatorInStore = useCallback((creatorId, data) => {
    dispatch({ type: 'UPDATE_CREATOR', creatorId, data });
  }, []);

  return (
    <StoreContext.Provider value={{
      ...state,
      buy, sell, markNotificationsRead, clearNotifications,
      getBuyPrice, getSellPrice, SPREAD, getDemandPressure,
      ASSET_TYPES, EVENT_TYPES, syncStatus,
      // Admin
      addCreatorToStore, removeCreatorFromStore, updateCreatorInStore,
    }}>
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be inside StoreProvider');
  return ctx;
}
