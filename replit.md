# Popclout — Creator Attention Market

## Overview
Popclout is a web application where users trade "shares" (clout) of social media creators and athletes. Prices are driven by:
1. A real-time attention score (weighted blend of followers, engagement, views)
2. An AMM (Automated Market Maker) constant-product pool per creator (x*y=k, like Uniswap v2)
3. Event impacts (viral videos, match results, movie releases)

## Tech Stack
- **Frontend**: React 19 + Vite 6
- **Backend**: Express.js
- **Database**: PostgreSQL (Replit built-in, pg pool)
- **Auth**: JWT tokens (localStorage, 30-day expiry, bcryptjs)
- **Styling**: Tailwind CSS 4
- **Routing**: React Router 7
- **Package Manager**: npm

## Architecture — Single Process
The app runs as one unified process on port 5000:
- `mvp/server/dev.js` — development entry (Express + Vite dev server on same port)
- `mvp/server/index.js` — production entry (Express + Vite static build on port 5000)
- nodemon watches `server/` only; Vite HMR shares the same HTTP server
- External API proxies (Spotify, Twitch, Instagram, ESPN Cricket) live in `dev.js`

## Price Engine — AMM (priceEngine.js)
The core pricing system uses a constant-product AMM per creator:

### Constant Product AMM (x * y = k)
- Each creator has a virtual liquidity pool seeded with `$8K-$500K` (scales with followers)
- **BUY**: spend currency → receive shares → pool price goes up
- **SELL**: spend shares → receive currency → pool price goes down
- `AMM_FEE = 0.3%` per swap (like Uniswap v2)
- Pool depth scales with `followers^2.2` so mega-creators need huge trades to move
- Pool slowly reverts `0.2%/tick` toward the attention-score fair value (trades persist ~25 min)

### Example price impact (pool depth ~$450K for MrBeast):
- $50 buy → +0.02% price impact
- $500 buy → +0.22% price impact
- $5,000 buy → +2.2% price impact

### Pipeline
1. Normalize platform data (followers, engagement, views) → 0-1 scores
2. Compute Attention Score (weighted blend per asset type)
3. Compute Attention Momentum (delta between ticks → ±5% price)
4. Event Impact (decaying, type-specific weights: creator=15%, actor=55%, athlete=50%)
5. Stability factor (log(followers) — damps big creators, amplifies small ones)
6. Fundamental price = basePrice × attentionMultiplier × eventImpact
7. AMM ratio = pool price / fundamental (>1 = buy pressure, <1 = sell pressure)
8. rawPrice = fundamental × AMM ratio × momentum
9. EMA smoothing (α=0.6), circuit breaker (±15%/tick), mean reversion (±3x range)

## Project Structure
```
mvp/
  server/
    dev.js               ← Unified dev server (Express + Vite on port 5000)
    index.js             ← Production server (Express + static build)
    db.js                ← PostgreSQL pool + schema (7 tables)
    middleware/auth.js   ← JWT middleware
    routes/
      auth.js            ← signup, login, /me
      profile.js         ← GET/PATCH profile
      portfolio.js       ← GET portfolio
      transactions.js    ← GET transactions
      trade.js           ← POST trade (atomic BEGIN/COMMIT)
      creators.js        ← CRUD creators
      prices.js          ← Price persistence (saved every 30s)
      logs.js            ← Admin logs
      submissions.js     ← Creator submission queue
      admin.js           ← User management, role assignment
  src/
    data/creators.js     ← Empty CREATORS array + computeBasePrice(totalFollowers) formula
    utils/priceEngine.js ← AMM + attention score + all pricing logic
    store/useStore.jsx   ← Global state, buy/sell via AMM pool
    services/
      dataSync.js        ← API sync (YouTube, Spotify, Twitch, Instagram, ESPN)
      database.js        ← API client (fetch wrappers)
    pages/
      Landing.jsx        ← Public landing page
      Home.jsx           ← Market (auth required)
      Explore.jsx        ← Creator list + search
      CreatorProfile.jsx ← Full creator page with bannerUrl hero + trade panel
      Vault.jsx          ← Portfolio management
```

## Database — PostgreSQL (7 tables)
```sql
profiles         — accounts, balances, roles (owner/user)
portfolios       — shares held per user per creator
transactions     — every trade (buy/sell) with price + total
creators         — creator records (for admin overrides)
creator_prices   — price persistence (saved every 30s, loaded on startup)
creator_submissions — user-submitted creator suggestions
logs             — admin activity log
```
Owner account: `xakky.plays@gmail.com` → automatically gets `owner` role on signup.

## API Data Sources (Configured)
- **YouTube**: Direct googleapis.com calls (`VITE_YOUTUBE_API_KEY`). Returns subscribers, views, engagement.
- **Spotify**: Token via server proxy (`/api/spotify/token`, `/spotify-api/`). Uses `SPOTIFY_CLIENT_ID/SECRET`. Note: basic Spotify developer access returns limited artist data (no followers/popularity) — albums and search work.
- **Twitch**: Server proxy (`/twitch-api/`). Uses `TWITCH_CLIENT_ID/SECRET`. Returns live status, viewer counts.
- **TikTok**: Free tikwm.com API (no key needed). Returns followers, likes, video data.
- **Instagram**: No free public API — returns null by design.
- **Sports**: TheSportsDB (free, key='3') for team data; balldontlie.io for NBA player stats.

## Creator Architecture — DB-Only
All creators come exclusively from the PostgreSQL `creators` table. No hardcoded seed data.
- `CREATORS` array in `data/creators.js` is empty — only exports `computeBasePrice(totalFollowers)` and constants
- Store dispatches `LOAD_CREATORS_FROM_DB` on app load → maps DB rows to creator objects with computed prices
- Landing page fetches `/api/creators` directly (no store dependency for public page)
- `computeBasePrice` formula: `min(50, max(5, log10(followers) * 7 - 16))` — log scale from follower count
- 5 seeded creators: MrBeast, CarryMinati, Billie Eilish, Virat Kohli, Krsna
- New creators added via admin panel or `/api/creators` POST endpoint

## Key Behaviors
- **No manual pricing**: base_price is always auto-calculated from social followers via `computeBasePrice()`. No price fields in submit/admin forms.
- **Price stability**: Circuit breaker at 8% max per tick, EMA smoothing (α=0.35), no random noise — prices only move from real data syncs, trades, or events.
- **Data sync**: Every 10 minutes, fetches live data from YouTube, Spotify, Twitch, TikTok, SportsDB. Price engine ticks every 3 seconds.
- **Price persistence**: prices saved to `creator_prices` every 10s; loaded on startup before engine starts (prevents base-price flash)
- **Social link auto-wiring**: user-added creators' social links (social_youtube, social_spotify, etc.) are auto-derived into `apiIds` for live data sync
- **AMM pool state**: lives in priceEngine.js module scope (memory); reinitializes on server restart from persisted price
- **Balance sync**: DB is authoritative; after every trade, frontend refreshes from DB
- **Event decay**: active events lose 10% impact per tick (3s intervals)
- **No random noise**: prices only move from real data, trades, or detected events
- **Data sync**: Client-side, runs 2s after page load, repeats every 10 minutes. Syncs 7 sources in parallel.
- **Spotify ID detection**: `fetchArtistData()` auto-detects 22-char Spotify IDs vs artist names, uses direct lookup or search accordingly.
