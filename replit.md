# Popclout — Creator Attention Market

## Overview
Popclout is a web application where users can trade "shares" (clout) of social media creators and athletes. Prices are driven by a dynamic attention score calculated from real social media metrics (followers, engagement, views, etc).

## Tech Stack
- **Frontend**: React 19 + Vite 6 (port 5000)
- **Backend**: Express.js + SQLite via better-sqlite3 (port 3001)
- **Auth**: JWT tokens stored in localStorage (30-day expiry, bcryptjs for password hashing)
- **Styling**: Tailwind CSS 4
- **Routing**: React Router 7
- **Package Manager**: npm

## Architecture
The app runs two processes via `concurrently`:
1. **Express API server** on port 3001 (`mvp/server/index.js`)
2. **Vite dev server** on port 5000 (`mvp/vite.config.js`)

Vite proxies all `/api/*` requests to the Express server. Social API proxies (Spotify, Twitch, Instagram, ESPN) are also handled at the Vite level.

## Project Structure
```
mvp/
  server/                   ← Express backend
    index.js                ← App entry point (port 3001)
    db.js                   ← SQLite setup + schema
    middleware/auth.js      ← JWT auth middleware
    routes/
      auth.js               ← signup, login, /me
      profile.js            ← GET/PATCH profile
      portfolio.js          ← GET portfolio
      transactions.js       ← GET transactions
      trade.js              ← POST trade (atomic SQLite tx)
      creators.js           ← CRUD creators
      logs.js               ← GET/POST logs
      submissions.js        ← GET/POST/PATCH creator submissions
      admin.js              ← GET users, set-role
  data/
    popclout.db             ← SQLite database (auto-created)
  src/
    lib/api.js              ← Fetch wrapper with JWT auth header
    hooks/useAuth.jsx       ← Auth context (JWT-based)
    services/database.js    ← All API calls (wraps api.js)
    components/             ← UI components
    pages/                  ← Landing, Home, Explore, CreatorProfile, Vault, AdminPanel, etc.
    store/useStore.jsx      ← Global state with 3-second price loop
    utils/priceEngine.js    ← Attention Score pipeline
    data/creators.js        ← Seed creator data
```

## Database Tables (SQLite)
- `profiles` — users with balance, role, password hash
- `portfolios` — user holdings (user_id + creator_id + shares + avg_buy_price)
- `transactions` — full trade history
- `creators` — admin-managed creator list (overrides seed data)
- `logs` — admin activity log
- `creator_submissions` — creator applications from users

## Auth System
- **JWT** stored in `localStorage` as `pc_token`
- Sent as `Authorization: Bearer <token>` on all API requests
- 30-day expiry, bcryptjs hashing
- Role system: `user` / `admin` / `owner`
- Owner email hardcoded: `xakky.plays@gmail.com` (always gets owner role)

## Key Features
- **Attention Market**: Creator prices driven by real-world social metrics
- **Live Price Engine**: 3-second update loop with normalization, momentum, and smoothing
- **Atomic Trades**: Buy/sell wrapped in SQLite transactions (balance + portfolio + history updated atomically)
- **Admin Panel**: Creator CRUD, user management, log viewer
- **Social API Proxies**: Spotify, Twitch, Instagram, ESPN Cricinfo proxied through Vite

## Environment Variables (optional)
- `JWT_SECRET` — JWT signing secret (defaults to a dev value)
- `SPOTIFY_CLIENT_ID` / `SPOTIFY_CLIENT_SECRET` — Spotify API
- `TWITCH_CLIENT_ID` / `TWITCH_CLIENT_SECRET` — Twitch API

## Running
```bash
cd mvp && npm run dev
# Starts both the Express server (port 3001) and Vite (port 5000)
```
