# Popclout — Creator Attention Market

## Overview
Popclout is a web application where users can trade "shares" (clout) of social media creators and athletes. Prices are driven by a dynamic attention score calculated from real social media metrics (followers, engagement, views, etc).

## Tech Stack
- **Frontend**: React 19 + Vite 6
- **Styling**: Tailwind CSS 4
- **Routing**: React Router 7
- **Backend/Auth/DB**: Supabase (PostgreSQL + Auth + Realtime)
- **Package Manager**: npm

## Project Structure
```
mvp/                    ← Main React application
  src/
    components/         ← UI components (CreatorCard, Header, NavBar, Sparkline)
    pages/              ← Landing, Home, Explore, CreatorProfile, Vault, AdminPanel
    services/           ← dataSync.js (API fetcher), database.js (Supabase queries)
    utils/              ← priceEngine.js (Attention Score pipeline)
    store/              ← useStore.jsx (global state with 3-second price loop)
  supabase/             ← SQL schema and setup scripts
  vite.config.js        ← Vite config with server-side admin proxy + API proxies
```

## Environment Variables Required
- `VITE_SUPABASE_URL` — Your Supabase project URL
- `VITE_SUPABASE_ANON_KEY` — Supabase anonymous/public key
- `SUPABASE_SERVICE_ROLE_KEY` — Service role key (for admin proxy, server-side only)
- `SPOTIFY_CLIENT_ID` / `SPOTIFY_CLIENT_SECRET` — Spotify API credentials
- `TWITCH_CLIENT_ID` / `TWITCH_CLIENT_SECRET` — Twitch API credentials

## Dev Server
- Runs on `0.0.0.0:5000` via `cd mvp && npm run dev`
- Vite's `allowedHosts: true` is set for Replit's proxy environment

## Key Features
- **Attention Market**: Creator prices driven by real-world social metrics, not just trading
- **Live Price Engine**: 3-second update loop with normalization, momentum, and smoothing
- **Admin Panel**: Server-side Supabase admin proxy (bypasses RLS) in vite.config.js
- **API Proxies**: Spotify, Twitch, Instagram, ESPN Cricinfo proxied through Vite dev server
- **Trading Simulation**: Virtual balance (1000 PC) with buy/sell spread and circuit breakers

## Deployment
- Static site deployment: `cd mvp && npm run build` → serves `mvp/dist`
