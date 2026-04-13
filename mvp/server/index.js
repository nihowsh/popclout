import express from 'express';
import cors from 'cors';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { existsSync } from 'fs';
import authRoutes from './routes/auth.js';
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
  console.error('[Server] Uncaught exception (kept alive):', err.message);
});
process.on('unhandledRejection', (reason) => {
  console.error('[Server] Unhandled rejection (kept alive):', reason);
});

const __dirname = dirname(fileURLToPath(import.meta.url));
const IS_PROD = process.env.NODE_ENV === 'production';

const app = express();
const PORT = process.env.PORT || process.env.API_PORT || (IS_PROD ? 3000 : 3001);
const HOST = IS_PROD ? '0.0.0.0' : 'localhost';

app.use(cors({ origin: true, credentials: true }));
app.use(express.json());

app.use('/api/auth', authRoutes);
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

if (IS_PROD) {
  const distPath = join(__dirname, '../dist');
  if (existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get('/{*path}', (req, res) => {
      res.sendFile(join(distPath, 'index.html'));
    });
  } else {
    console.warn('[Server] No dist/ folder found — run "npm run build" first');
  }
}

app.use((err, req, res, _next) => {
  console.error('[Server] Route error:', err.message);
  res.status(500).json({ error: 'Internal server error' });
});

function startServer(port, attempt = 0) {
  const server = app.listen(port, HOST, () => {
    console.log(`[Server] ${IS_PROD ? 'Production' : 'API'} server running on http://${HOST}:${port}`);
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE' && attempt < 5) {
      console.warn(`[Server] Port ${port} in use, retrying in 2s... (attempt ${attempt + 1})`);
      setTimeout(() => startServer(port, attempt + 1), 2000);
    } else {
      console.error('[Server] Fatal listen error:', err.message);
      process.exit(1);
    }
  });
}

startServer(PORT);
