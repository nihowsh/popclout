import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import db from '../db.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';

const router = Router();

router.get('/', (req, res) => {
  try {
    const rows = db.prepare('SELECT * FROM creators ORDER BY created_at ASC').all();
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', requireAdmin, (req, res) => {
  const { name, handle, asset_type, category, description, base_price, avatar,
    banner_gradient, social_youtube, social_instagram, social_tiktok, social_twitch,
    social_spotify, platforms, total_followers, api_ids, growth_rate, verified } = req.body;
  if (!name) return res.status(400).json({ error: 'Name is required' });
  const id = req.body.id || uuid();
  try {
    db.prepare(`INSERT OR IGNORE INTO creators
      (id, name, handle, asset_type, category, description, base_price, avatar,
       banner_gradient, social_youtube, social_instagram, social_tiktok, social_twitch,
       social_spotify, platforms, total_followers, api_ids, growth_rate, verified, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(id, name, handle || null, asset_type || 'creator', category || null, description || null,
        base_price || 10, avatar || null, banner_gradient || null,
        social_youtube || null, social_instagram || null, social_tiktok || null,
        social_twitch || null, social_spotify || null,
        typeof platforms === 'object' ? JSON.stringify(platforms) : (platforms || '{}'),
        total_followers || 0,
        typeof api_ids === 'object' ? JSON.stringify(api_ids) : (api_ids || '{}'),
        growth_rate || 0.01, verified !== false ? 1 : 0, req.user.id);
    const creator = db.prepare('SELECT * FROM creators WHERE id = ?').get(id);
    res.json(creator);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.patch('/:id', requireAdmin, (req, res) => {
  const allowed = ['name','handle','asset_type','category','description','base_price','avatar',
    'banner_gradient','social_youtube','social_instagram','social_tiktok','social_twitch',
    'social_spotify','platforms','total_followers','api_ids','growth_rate','verified'];
  const updates = [];
  const params = [];
  for (const [k, v] of Object.entries(req.body)) {
    if (!allowed.includes(k)) continue;
    updates.push(`${k} = ?`);
    if ((k === 'platforms' || k === 'api_ids') && typeof v === 'object') {
      params.push(JSON.stringify(v));
    } else {
      params.push(v);
    }
  }
  if (updates.length === 0) return res.status(400).json({ error: 'Nothing to update' });
  updates.push("updated_at = datetime('now')");
  params.push(req.params.id);
  try {
    db.prepare(`UPDATE creators SET ${updates.join(', ')} WHERE id = ?`).run(...params);
    const creator = db.prepare('SELECT * FROM creators WHERE id = ?').get(req.params.id);
    res.json(creator || { success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', requireAdmin, (req, res) => {
  try {
    db.prepare('DELETE FROM creators WHERE id = ?').run(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
