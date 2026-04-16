import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import db from '../db.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';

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

function deriveApiIds(socialFields) {
  const apiIds = {};
  if (socialFields.social_youtube) {
    const ytId = extractYouTubeId(socialFields.social_youtube);
    if (ytId) apiIds.youtube = ytId;
  }
  if (socialFields.social_spotify) {
    apiIds.spotify = extractHandle(socialFields.social_spotify, 'spotify\\.com') || socialFields.social_spotify.trim();
  }
  if (socialFields.social_tiktok) {
    apiIds.tiktok = extractHandle(socialFields.social_tiktok, 'tiktok\\.com');
  }
  if (socialFields.social_twitch) {
    apiIds.twitch = extractHandle(socialFields.social_twitch, 'twitch\\.tv');
  }
  if (socialFields.social_instagram) {
    apiIds.instagram = extractHandle(socialFields.social_instagram, 'instagram\\.com');
  }
  return apiIds;
}

const router = Router();

router.get('/', async (req, res) => {
  try {
    const { rows } = await db.query('SELECT * FROM creators ORDER BY created_at ASC');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', requireAdmin, async (req, res) => {
  const { name, handle, asset_type, category, description, base_price, avatar, banner,
    banner_gradient, social_youtube, social_instagram, social_tiktok, social_twitch,
    social_spotify, platforms, total_followers, api_ids, growth_rate, verified, archetype } = req.body;
  if (!name) return res.status(400).json({ error: 'Name is required' });
  const id = req.body.id || uuid();

  const derived = deriveApiIds({ social_youtube, social_instagram, social_tiktok, social_twitch, social_spotify });
  const existingApiIds = typeof api_ids === 'object' ? api_ids : JSON.parse(api_ids || '{}');
  const mergedApiIds = { ...existingApiIds, ...derived };

  try {
    await db.query(
      `INSERT INTO creators
        (id, name, handle, asset_type, category, description, base_price, avatar, banner,
         banner_gradient, social_youtube, social_instagram, social_tiktok, social_twitch,
         social_spotify, platforms, total_followers, api_ids, growth_rate, verified, created_by, archetype)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22)
       ON CONFLICT (id) DO NOTHING`,
      [
        id, name, handle || null, asset_type || 'creator', category || null, description || null,
        base_price || 0, avatar || null, banner || null, banner_gradient || null,
        social_youtube || null, social_instagram || null, social_tiktok || null,
        social_twitch || null, social_spotify || null,
        typeof platforms === 'object' ? JSON.stringify(platforms) : (platforms || '{}'),
        total_followers || 0,
        JSON.stringify(mergedApiIds),
        growth_rate || 0.01, verified !== false ? 1 : 0, req.user.id, archetype || null,
      ]
    );
    const { rows } = await db.query('SELECT * FROM creators WHERE id = $1', [id]);
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.patch('/:id', requireAdmin, async (req, res) => {
  const allowed = ['name','handle','asset_type','category','description','base_price','avatar','banner',
    'banner_gradient','social_youtube','social_instagram','social_tiktok','social_twitch',
    'social_spotify','platforms','total_followers','api_ids','growth_rate','verified'];
  const updates = [];
  const params = [];
  let idx = 1;
  for (const [k, v] of Object.entries(req.body)) {
    if (!allowed.includes(k)) continue;
    updates.push(`${k} = $${idx++}`);
    if ((k === 'platforms' || k === 'api_ids') && typeof v === 'object') {
      params.push(JSON.stringify(v));
    } else {
      params.push(v);
    }
  }
  if (updates.length === 0) return res.status(400).json({ error: 'Nothing to update' });
  updates.push(`updated_at = NOW()`);
  params.push(req.params.id);
  try {
    await db.query(`UPDATE creators SET ${updates.join(', ')} WHERE id = $${idx}`, params);
    const { rows } = await db.query('SELECT * FROM creators WHERE id = $1', [req.params.id]);
    res.json(rows[0] || { success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', requireAdmin, async (req, res) => {
  try {
    await db.query('DELETE FROM creators WHERE id = $1', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const ALLOWED_PLATFORM_KEYS = new Set(['youtube','spotify','tiktok','twitch','instagram']);
const ALLOWED_STAT_KEYS = new Set([
  'followers','engagement','totalViews','avgViews','likes','videoCount',
  'posts','verified','popularity','viewCount','isLive','viewerCount','gameName',
  'videos','viralCount','bestVideo','contentVelocity','topTracks','bestTrack',
  'latestRelease','isNewRelease','trendingTrackCount','recentPosts','avgLikes',
]);

function sanitizePlatforms(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const clean = {};
  for (const [platform, data] of Object.entries(raw)) {
    if (!ALLOWED_PLATFORM_KEYS.has(platform)) continue;
    if (!data || typeof data !== 'object') continue;
    const entry = {};
    for (const [key, val] of Object.entries(data)) {
      if (ALLOWED_STAT_KEYS.has(key)) entry[key] = val;
    }
    clean[platform] = entry;
  }
  return Object.keys(clean).length > 0 ? clean : null;
}

router.post('/sync-platforms', requireAdmin, async (req, res) => {
  const updates = req.body;
  if (!Array.isArray(updates) || updates.length > 100) {
    return res.status(400).json({ error: 'Expected array of {id, platforms, total_followers}, max 100' });
  }
  try {
    let count = 0;
    for (const u of updates) {
      if (!u.id || typeof u.id !== 'string' || u.id.length > 100) continue;
      const platforms = sanitizePlatforms(u.platforms);
      if (!platforms) continue;
      const followers = Math.max(0, Math.min(parseInt(u.total_followers, 10) || 0, 2_000_000_000));
      await db.query(
        `UPDATE creators SET platforms = $1, total_followers = $2, updated_at = NOW() WHERE id = $3`,
        [JSON.stringify(platforms), followers, u.id]
      );
      count++;
    }
    res.json({ updated: count });
  } catch (err) {
    console.error('[Creators] Sync platforms error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ── Attention Snapshots ──────────────────────────────────────────────────────
// POST /api/creators/snapshots — batch upsert hourly attention rollups
router.post('/snapshots', requireAdmin, async (req, res) => {
  const items = req.body;
  if (!Array.isArray(items) || items.length > 1000) return res.status(400).json({ error: 'Expected array (max 1000)' });
  try {
    let n = 0;
    for (const it of items) {
      if (!it.creator_id || !it.snapshot_hour) continue;
      const total = Math.max(0, Number(it.total_attention) || 0);
      const per = it.per_platform && typeof it.per_platform === 'object' ? it.per_platform : {};
      await db.query(
        `INSERT INTO attention_snapshots (creator_id, snapshot_hour, per_platform, total_attention)
         VALUES ($1, date_trunc('hour', $2::timestamptz), $3, $4)
         ON CONFLICT (creator_id, snapshot_hour) DO UPDATE
           SET per_platform = EXCLUDED.per_platform, total_attention = EXCLUDED.total_attention`,
        [it.creator_id, it.snapshot_hour, JSON.stringify(per), total]
      );
      n++;
    }
    res.json({ inserted: n });
  } catch (err) {
    console.error('[Snapshots] error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/creators/:id/snapshots/attention?hours=168
router.get('/:id/snapshots/attention', async (req, res) => {
  const hours = Math.min(parseInt(req.query.hours, 10) || 168, 720);
  try {
    const { rows } = await db.query(
      `SELECT snapshot_hour, total_attention, per_platform
       FROM attention_snapshots
       WHERE creator_id = $1 AND snapshot_hour > NOW() - ($2 || ' hours')::interval
       ORDER BY snapshot_hour ASC`,
      [req.params.id, String(hours)]
    );
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ── Events Log ───────────────────────────────────────────────────────────────
// GET /api/creators/:id/events — active events (not yet expired)
router.get('/:id/events', async (req, res) => {
  try {
    const { rows } = await db.query(
      `SELECT id, event_type, weight, halflife_hours, source_key, source, label, started_at, expires_at
       FROM events_log
       WHERE creator_id = $1
         AND (expires_at IS NULL OR expires_at > NOW())
         AND started_at > NOW() - INTERVAL '14 days'
       ORDER BY started_at DESC LIMIT 50`,
      [req.params.id]
    );
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// POST /api/creators/:id/events — admin event injection (or auto, with source_key dedup)
router.post('/:id/events', requireAdmin, async (req, res) => {
  const { event_type, weight, halflife_hours, source_key, source, label, expires_in_hours } = req.body;
  if (!event_type) return res.status(400).json({ error: 'event_type required' });
  const w = Number(weight); const hl = Number(halflife_hours);
  if (!Number.isFinite(w) || !Number.isFinite(hl) || hl <= 0) return res.status(400).json({ error: 'invalid weight/halflife' });
  try {
    // Per-source dedup: if same source_key fired in last 7 days for this creator, skip
    if (source_key && source !== 'admin') {
      const { rows: existing } = await db.query(
        `SELECT id FROM events_log
         WHERE creator_id = $1 AND source_key = $2 AND started_at > NOW() - INTERVAL '7 days'`,
        [req.params.id, source_key]
      );
      if (existing.length > 0) return res.json({ deduped: true, existingId: existing[0].id });
    }
    // Cap concurrent auto events at 2
    if (source !== 'admin') {
      const { rows: act } = await db.query(
        `SELECT COUNT(*)::int AS n FROM events_log
         WHERE creator_id = $1 AND source = 'auto'
           AND (expires_at IS NULL OR expires_at > NOW())
           AND started_at > NOW() - INTERVAL '7 days'`,
        [req.params.id]
      );
      if ((act[0]?.n || 0) >= 2) return res.json({ skipped: 'max_concurrent_auto' });
    }
    const id = uuid();
    const expiresAt = expires_in_hours ? new Date(Date.now() + expires_in_hours * 3600000) : null;
    await db.query(
      `INSERT INTO events_log (id, creator_id, event_type, weight, halflife_hours, source_key, source, label, expires_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [id, req.params.id, event_type, w, hl, source_key || null, source || 'admin', label || null, expiresAt]
    );
    res.json({ id, event_type, weight: w, halflife_hours: hl });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// DELETE /api/creators/:id/events/:eventId
router.delete('/:id/events/:eventId', requireAdmin, async (req, res) => {
  try {
    await db.query(`DELETE FROM events_log WHERE id = $1 AND creator_id = $2`, [req.params.eventId, req.params.id]);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

export default router;
