import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import db from '../db.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';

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
    social_spotify, platforms, total_followers, api_ids, growth_rate, verified } = req.body;
  if (!name) return res.status(400).json({ error: 'Name is required' });
  const id = req.body.id || uuid();
  try {
    await db.query(
      `INSERT INTO creators
        (id, name, handle, asset_type, category, description, base_price, avatar, banner,
         banner_gradient, social_youtube, social_instagram, social_tiktok, social_twitch,
         social_spotify, platforms, total_followers, api_ids, growth_rate, verified, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)
       ON CONFLICT (id) DO NOTHING`,
      [
        id, name, handle || null, asset_type || 'creator', category || null, description || null,
        base_price || 10, avatar || null, banner || null, banner_gradient || null,
        social_youtube || null, social_instagram || null, social_tiktok || null,
        social_twitch || null, social_spotify || null,
        typeof platforms === 'object' ? JSON.stringify(platforms) : (platforms || '{}'),
        total_followers || 0,
        typeof api_ids === 'object' ? JSON.stringify(api_ids) : (api_ids || '{}'),
        growth_rate || 0.01, verified !== false ? 1 : 0, req.user.id,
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

export default router;
