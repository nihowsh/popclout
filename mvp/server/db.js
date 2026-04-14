import pkg from 'pg';
const { Pool } = pkg;

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL?.includes('localhost') ? false : { rejectUnauthorized: false },
  max: 10,
  idleTimeoutMillis: 30000,
});

pool.on('error', (err) => {
  console.error('[DB] Unexpected pool error:', err.message);
});

const schema = `
  CREATE TABLE IF NOT EXISTS profiles (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    balance FLOAT DEFAULT 1000.0,
    role TEXT DEFAULT 'user',
    avatar_url TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
  );

  CREATE TABLE IF NOT EXISTS portfolios (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    creator_id TEXT NOT NULL,
    shares FLOAT NOT NULL DEFAULT 0,
    avg_buy_price FLOAT NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(user_id, creator_id)
  );

  CREATE TABLE IF NOT EXISTS transactions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    creator_id TEXT NOT NULL,
    type TEXT NOT NULL,
    shares FLOAT NOT NULL,
    price FLOAT NOT NULL,
    total FLOAT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
  );

  CREATE TABLE IF NOT EXISTS creators (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    handle TEXT,
    asset_type TEXT DEFAULT 'creator',
    category TEXT,
    description TEXT,
    base_price FLOAT DEFAULT 10,
    avatar TEXT,
    banner_gradient TEXT,
    social_youtube TEXT,
    social_instagram TEXT,
    social_tiktok TEXT,
    social_twitch TEXT,
    social_spotify TEXT,
    platforms TEXT DEFAULT '{}',
    total_followers INTEGER DEFAULT 0,
    api_ids TEXT DEFAULT '{}',
    growth_rate FLOAT DEFAULT 0.01,
    verified INTEGER DEFAULT 1,
    created_by TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
  );

  CREATE TABLE IF NOT EXISTS logs (
    id TEXT PRIMARY KEY,
    type TEXT DEFAULT 'admin',
    action TEXT,
    details TEXT DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW()
  );

  CREATE TABLE IF NOT EXISTS creator_submissions (
    id TEXT PRIMARY KEY,
    name TEXT,
    handle TEXT,
    platform TEXT,
    reason TEXT,
    submitted_by TEXT,
    status TEXT DEFAULT 'pending',
    reviewed_by TEXT,
    reviewed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
  );

  CREATE TABLE IF NOT EXISTS creator_prices (
    creator_id TEXT PRIMARY KEY,
    current_price FLOAT NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW()
  );
`;

// Migrations: add columns that didn't exist in the original schema
const migrations = `
  ALTER TABLE profiles ADD COLUMN IF NOT EXISTS replit_id TEXT;
  CREATE UNIQUE INDEX IF NOT EXISTS profiles_replit_id_idx ON profiles (replit_id) WHERE replit_id IS NOT NULL;
  ALTER TABLE creators ADD COLUMN IF NOT EXISTS banner TEXT;
  ALTER TABLE creator_submissions ADD COLUMN IF NOT EXISTS asset_type TEXT;
  ALTER TABLE creator_submissions ADD COLUMN IF NOT EXISTS category TEXT;
  ALTER TABLE creator_submissions ADD COLUMN IF NOT EXISTS description TEXT;
  ALTER TABLE creator_submissions ADD COLUMN IF NOT EXISTS avatar TEXT;
  ALTER TABLE creator_submissions ADD COLUMN IF NOT EXISTS banner TEXT;
  ALTER TABLE creator_submissions ADD COLUMN IF NOT EXISTS social_youtube TEXT;
  ALTER TABLE creator_submissions ADD COLUMN IF NOT EXISTS social_instagram TEXT;
  ALTER TABLE creator_submissions ADD COLUMN IF NOT EXISTS social_tiktok TEXT;
  ALTER TABLE creator_submissions ADD COLUMN IF NOT EXISTS social_twitch TEXT;
  ALTER TABLE creator_submissions ADD COLUMN IF NOT EXISTS social_spotify TEXT;
  ALTER TABLE creator_submissions ADD COLUMN IF NOT EXISTS base_price FLOAT DEFAULT 10;
`;

async function initSchema() {
  try {
    await pool.query(schema);
    await pool.query(migrations);
    console.log('[DB] PostgreSQL schema ready');
  } catch (err) {
    console.error('[DB] Schema init error:', err.message);
  }
}

initSchema();

const db = {
  query: (text, params) => pool.query(text, params),
  pool,
};

export default db;
