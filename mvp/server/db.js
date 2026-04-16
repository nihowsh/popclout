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

  CREATE TABLE IF NOT EXISTS follower_snapshots (
    creator_id TEXT NOT NULL,
    snapshot_date DATE NOT NULL,
    total_followers BIGINT NOT NULL DEFAULT 0,
    per_platform JSONB DEFAULT '{}',
    PRIMARY KEY (creator_id, snapshot_date)
  );

  CREATE TABLE IF NOT EXISTS attention_snapshots (
    creator_id TEXT NOT NULL,
    snapshot_hour TIMESTAMPTZ NOT NULL,
    per_platform JSONB DEFAULT '{}',
    total_attention DOUBLE PRECISION DEFAULT 0,
    PRIMARY KEY (creator_id, snapshot_hour)
  );

  CREATE TABLE IF NOT EXISTS events_log (
    id TEXT PRIMARY KEY,
    creator_id TEXT NOT NULL,
    event_type TEXT NOT NULL,
    weight DOUBLE PRECISION NOT NULL,
    halflife_hours DOUBLE PRECISION NOT NULL,
    source_key TEXT,
    source TEXT DEFAULT 'auto',
    label TEXT,
    started_at TIMESTAMPTZ DEFAULT NOW(),
    expires_at TIMESTAMPTZ
  );

  CREATE INDEX IF NOT EXISTS attention_snapshots_creator_hour_idx ON attention_snapshots (creator_id, snapshot_hour DESC);
  CREATE INDEX IF NOT EXISTS follower_snapshots_creator_date_idx ON follower_snapshots (creator_id, snapshot_date DESC);
  CREATE INDEX IF NOT EXISTS events_log_creator_started_idx ON events_log (creator_id, started_at DESC);
  CREATE INDEX IF NOT EXISTS events_log_source_key_idx ON events_log (creator_id, source_key, started_at DESC);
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
  ALTER TABLE creators ADD COLUMN IF NOT EXISTS archetype TEXT;
  UPDATE creators SET archetype = CASE
    WHEN asset_type = 'athlete' THEN 'sports_athlete'
    WHEN category IN ('Music','Hip-Hop','Bollywood') THEN 'musician'
    WHEN category IN ('Gaming/Streaming','Gaming') THEN 'streamer'
    WHEN category IN ('Entertainment','Comedy','Comedy/Roast','Gaming/Entertainment') THEN 'youtuber'
    ELSE 'generalist'
  END WHERE archetype IS NULL;
`;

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
  if (val.startsWith('c/') || val.startsWith('user/')) return '';
  val = val.replace(/^@/, '').split('/')[0].split('?')[0];
  if (!val) return '';
  return `@${val}`;
}

function extractHandle(url, domain) {
  if (!url) return '';
  let h = url.trim();
  h = h.replace(new RegExp(`^https?://(www\\.)?${domain}/`), '');
  h = h.replace(new RegExp(`^https?://(open\\.)?${domain}/artist/`), '');
  h = h.replace(/^@/, '').split('/')[0].split('?')[0];
  return h;
}

async function backfillApiIds() {
  try {
    const { rows } = await pool.query(
      `SELECT id, social_youtube, social_instagram, social_tiktok, social_twitch, social_spotify, api_ids
       FROM creators WHERE api_ids IS NULL OR api_ids = '{}' OR api_ids = ''`
    );
    let fixed = 0;
    for (const row of rows) {
      const apiIds = {};
      if (row.social_youtube) {
        const ytId = extractYouTubeId(row.social_youtube);
        if (ytId) apiIds.youtube = ytId;
      }
      if (row.social_spotify) {
        apiIds.spotify = extractHandle(row.social_spotify, 'spotify\\.com') || row.social_spotify.trim();
      }
      if (row.social_tiktok) {
        apiIds.tiktok = extractHandle(row.social_tiktok, 'tiktok\\.com');
      }
      if (row.social_twitch) {
        apiIds.twitch = extractHandle(row.social_twitch, 'twitch\\.tv');
      }
      if (row.social_instagram) {
        apiIds.instagram = extractHandle(row.social_instagram, 'instagram\\.com');
      }
      if (Object.keys(apiIds).length > 0) {
        await pool.query(`UPDATE creators SET api_ids = $1, updated_at = NOW() WHERE id = $2`, [JSON.stringify(apiIds), row.id]);
        fixed++;
        console.log(`[DB] Backfilled api_ids for "${row.id}":`, apiIds);
      }
    }
    if (fixed > 0) console.log(`[DB] Backfilled api_ids for ${fixed} creator(s)`);
  } catch (err) {
    console.error('[DB] Backfill api_ids error:', err.message);
  }
}

const DEFAULT_CREATORS = [
  {
    id: 'mrbeast',
    name: 'MrBeast',
    handle: 'mrbeast',
    asset_type: 'creator',
    category: 'Entertainment',
    description: 'Philanthropist & content king. Extreme challenges, massive giveaways.',
    base_price: 0,
    avatar: 'https://unavatar.io/youtube/@MrBeast',
    banner: 'https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?w=1400&h=400&fit=crop&q=80',
    banner_gradient: 'from-blue-600 via-cyan-500 to-green-400',
    social_youtube: 'https://youtube.com/@MrBeast',
    social_instagram: 'https://instagram.com/mrbeast',
    social_tiktok: 'https://tiktok.com/@mrbeast',
    social_twitch: null,
    social_spotify: null,
    total_followers: 602479761,
    api_ids: '{"youtube":"@MrBeast","tiktok":"mrbeast","instagram":"mrbeast"}',
    growth_rate: 0.025,
  },
  {
    id: 'carryminati',
    name: 'CarryMinati',
    handle: 'carryminati',
    asset_type: 'creator',
    category: 'Comedy/Roast',
    description: "India's roast king Ajey Nagar. Sharp commentary on internet culture.",
    base_price: 0,
    avatar: 'https://unavatar.io/youtube/@CarryMinati',
    banner: 'https://images.unsplash.com/photo-1542751371-adc38448a05e?w=1400&h=400&fit=crop&q=80',
    banner_gradient: 'from-red-600 via-orange-500 to-yellow-400',
    social_youtube: 'https://youtube.com/@CarryMinati',
    social_instagram: 'https://instagram.com/carryyminati',
    social_tiktok: 'https://tiktok.com/@carryminati',
    social_twitch: null,
    social_spotify: null,
    total_followers: 46788767,
    api_ids: '{"youtube":"@CarryMinati","tiktok":"carryminati","instagram":"carryyminati"}',
    growth_rate: 0.018,
  },
  {
    id: 'billie-eilish',
    name: 'Billie Eilish',
    handle: 'billie-eilish',
    asset_type: 'creator',
    category: 'Music',
    description: 'Grammy-winning artist. Genre-defying music. Most streamed on Spotify.',
    base_price: 0,
    avatar: 'https://unavatar.io/instagram/billieeilish',
    banner: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=1400&h=400&fit=crop&q=80',
    banner_gradient: 'from-green-700 via-emerald-500 to-lime-400',
    social_youtube: 'https://youtube.com/@BillieEilish',
    social_instagram: 'https://instagram.com/billieeilish',
    social_tiktok: 'https://tiktok.com/@billieeilish',
    social_twitch: null,
    social_spotify: '6qqNVTkY8uBg9cP3Jd7DAH',
    total_followers: 132455188,
    api_ids: '{"youtube":"@BillieEilish","spotify":"6qqNVTkY8uBg9cP3Jd7DAH","tiktok":"billieeilish","instagram":"billieeilish"}',
    growth_rate: 0.012,
  },
  {
    id: 'virat-kohli',
    name: 'Virat Kohli',
    handle: 'virat-kohli',
    asset_type: 'athlete',
    category: 'Cricket',
    description: 'King Kohli. Most followed cricketer ever. 80+ international centuries.',
    base_price: 0,
    avatar: 'https://unavatar.io/instagram/virat.kohli',
    banner: 'https://images.unsplash.com/photo-1540747913346-19212a4b77fb?w=1400&h=400&fit=crop&q=80',
    banner_gradient: 'from-blue-800 via-blue-600 to-sky-400',
    social_youtube: null,
    social_instagram: 'https://instagram.com/virat.kohli',
    social_tiktok: null,
    social_twitch: null,
    social_spotify: null,
    total_followers: 271000000,
    api_ids: '{"instagram":"virat.kohli"}',
    growth_rate: 0.006,
  },
  {
    id: 'krsna',
    name: 'Krsna',
    handle: 'krsna',
    asset_type: 'creator',
    category: 'Hip-Hop',
    description: "India's #1 hip-hop artist. Raw bars, sharp lyricism.",
    base_price: 0,
    avatar: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQOju-giYleLmdlLeuYset_kym-HfqlXuEXzDU5FZSCnfL_BDpQDSW_JrtDq4FAQyKZkgMLo1vqLzSoReoCf34PXbaZcgk1fISFhjU4Vg0&s=10',
    banner: null,
    banner_gradient: null,
    social_youtube: 'https://www.youtube.com/@KRSNAOfficial',
    social_instagram: 'https://www.instagram.com/realkrsna/',
    social_tiktok: null,
    social_twitch: null,
    social_spotify: 'https://open.spotify.com/artist/5C1S9XwxMuuCciutwMhp5t',
    total_followers: 2040000,
    api_ids: '{"youtube":"@KRSNAOfficial","spotify":"5C1S9XwxMuuCciutwMhp5t","instagram":"realkrsna"}',
    growth_rate: 0.01,
  },
];

async function seedCreators() {
  try {
    const { rows } = await pool.query('SELECT COUNT(*) as count FROM creators');
    if (parseInt(rows[0].count, 10) > 0) return;
    console.log('[DB] Seeding default creators...');
    for (const c of DEFAULT_CREATORS) {
      await pool.query(
        `INSERT INTO creators (id, name, handle, asset_type, category, description, base_price, avatar, banner, banner_gradient,
           social_youtube, social_instagram, social_tiktok, social_twitch, social_spotify,
           total_followers, api_ids, growth_rate, verified)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,1)
         ON CONFLICT (id) DO NOTHING`,
        [c.id, c.name, c.handle, c.asset_type, c.category, c.description, c.base_price,
         c.avatar, c.banner, c.banner_gradient, c.social_youtube, c.social_instagram,
         c.social_tiktok, c.social_twitch, c.social_spotify, c.total_followers,
         c.api_ids, c.growth_rate]
      );
    }
    console.log(`[DB] Seeded ${DEFAULT_CREATORS.length} default creators`);
  } catch (err) {
    console.error('[DB] Seed creators error:', err.message);
  }
}

async function initSchema() {
  try {
    await pool.query(schema);
    await pool.query(migrations);
    console.log('[DB] PostgreSQL schema ready');
    await seedCreators();
    await backfillApiIds();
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
