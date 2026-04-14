import express from 'express';
import cors from 'cors';
import { createServer as createViteServer } from 'vite';
import { createServer as createHttpServer } from 'http';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { createProxyMiddleware } from 'http-proxy-middleware';

import session from 'express-session';
import authRoutes from './routes/auth.js';
import googleAuthRoutes from './routes/google-auth.js';
import replitAuthRoutes from './routes/replit-auth.js';
import profileRoutes from './routes/profile.js';
import portfolioRoutes from './routes/portfolio.js';
import transactionRoutes from './routes/transactions.js';
import tradeRoutes from './routes/trade.js';
import creatorRoutes from './routes/creators.js';
import logRoutes from './routes/logs.js';
import submissionRoutes from './routes/submissions.js';
import adminRoutes from './routes/admin.js';
import priceRoutes from './routes/prices.js';

process.on('uncaughtException', (err) => {
  console.error('[Server] Uncaught exception:', err.message);
});
process.on('unhandledRejection', (reason) => {
  console.error('[Server] Unhandled rejection:', reason);
});

const __dirname = dirname(fileURLToPath(import.meta.url));
const PORT = 5000;

async function start() {
  const app = express();

  app.use(cors({ origin: true, credentials: true }));
  app.use(express.json());

  app.use(session({
    secret: process.env.SESSION_SECRET || 'popclout-dev-secret',
    resave: false,
    saveUninitialized: false,
    cookie: { secure: false, maxAge: 10 * 60 * 1000 }, // 10 min — only used for OAuth state
  }));

  app.use('/api/auth', authRoutes);
  app.use('/api/auth', googleAuthRoutes);
  app.use('/api/auth', replitAuthRoutes);
  app.use('/api/profile', profileRoutes);
  app.use('/api/portfolio', portfolioRoutes);
  app.use('/api/transactions', transactionRoutes);
  app.use('/api/trade', tradeRoutes);
  app.use('/api/creators', creatorRoutes);
  app.use('/api/logs', logRoutes);
  app.use('/api/submissions', submissionRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/prices', priceRoutes);
  app.get('/api/health', (_, res) => res.json({ ok: true }));

  // ── External API proxies (replaces Vite proxy config for dev) ──
  const env = process.env;

  app.use('/api/spotify/token', createProxyMiddleware({
    target: 'https://accounts.spotify.com',
    changeOrigin: true,
    pathRewrite: () => '/api/token',
    on: {
      proxyReq(proxyReq) {
        const id = env.SPOTIFY_CLIENT_ID;
        const secret = env.SPOTIFY_CLIENT_SECRET;
        if (!id || !secret) return;
        const auth = Buffer.from(`${id}:${secret}`).toString('base64');
        proxyReq.setHeader('Authorization', `Basic ${auth}`);
        proxyReq.setHeader('Content-Type', 'application/x-www-form-urlencoded');
        const body = 'grant_type=client_credentials';
        proxyReq.setHeader('Content-Length', Buffer.byteLength(body));
        proxyReq.end(body);
      },
    },
  }));

  app.use('/api/twitch/token', createProxyMiddleware({
    target: 'https://id.twitch.tv',
    changeOrigin: true,
    pathRewrite: () => '/oauth2/token',
    on: {
      proxyReq(proxyReq) {
        const id = env.TWITCH_CLIENT_ID;
        const secret = env.TWITCH_CLIENT_SECRET;
        if (!id || !secret) return;
        proxyReq.setHeader('Content-Type', 'application/x-www-form-urlencoded');
        const body = `client_id=${id}&client_secret=${secret}&grant_type=client_credentials`;
        proxyReq.setHeader('Content-Length', Buffer.byteLength(body));
        proxyReq.end(body);
      },
    },
  }));

  app.use('/spotify-api', createProxyMiddleware({
    target: 'https://api.spotify.com',
    changeOrigin: true,
    pathRewrite: (p) => p.replace(/^\/spotify-api/, ''),
  }));

  app.use('/twitch-api', createProxyMiddleware({
    target: 'https://api.twitch.tv',
    changeOrigin: true,
    pathRewrite: (p) => p.replace(/^\/twitch-api/, ''),
    on: {
      proxyReq(proxyReq) {
        const id = env.TWITCH_CLIENT_ID;
        if (id) proxyReq.setHeader('Client-Id', id);
      },
    },
  }));

  app.use('/ig-api', createProxyMiddleware({
    target: 'https://i.instagram.com',
    changeOrigin: true,
    pathRewrite: (p) => p.replace(/^\/ig-api/, ''),
    on: {
      proxyReq(proxyReq) {
        proxyReq.setHeader('User-Agent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36');
        proxyReq.setHeader('x-ig-app-id', '936619743392459');
        proxyReq.setHeader('Accept', '*/*');
        proxyReq.setHeader('Origin', 'https://www.instagram.com');
        proxyReq.setHeader('Referer', 'https://www.instagram.com/');
      },
    },
  }));

  app.use('/espn-cric-api', createProxyMiddleware({
    target: 'https://hs-consumer-api.espncricinfo.com',
    changeOrigin: true,
    pathRewrite: (p) => p.replace(/^\/espn-cric-api/, ''),
    on: {
      proxyReq(proxyReq) {
        proxyReq.setHeader('User-Agent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36');
        proxyReq.setHeader('Accept', 'application/json');
        proxyReq.setHeader('Origin', 'https://www.espncricinfo.com');
        proxyReq.setHeader('Referer', 'https://www.espncricinfo.com/');
      },
    },
  }));

  app.use((err, req, res, _next) => {
    console.error('[Server] Route error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  });

  const httpServer = createHttpServer(app);

  const vite = await createViteServer({
    server: {
      middlewareMode: true,
      hmr: { server: httpServer },
    },
    appType: 'spa',
    root: join(__dirname, '..'),
  });

  app.use(vite.middlewares);

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`[Server] Dev server running on http://0.0.0.0:${PORT}`);
  });

  httpServer.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.warn(`[Server] Port ${PORT} in use, retrying in 2s...`);
      setTimeout(() => httpServer.listen(PORT, '0.0.0.0'), 2000);
    } else {
      console.error('[Server] Fatal error:', err.message);
    }
  });
}

start().catch((err) => {
  console.error('[Server] Failed to start:', err);
  process.exit(1);
});
