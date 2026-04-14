import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import db from '../db.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';

const router = Router();

router.get('/', requireAdmin, async (req, res) => {
  const status = req.query.status || null;
  try {
    const { rows } = status
      ? await db.query('SELECT * FROM creator_submissions WHERE status = $1 ORDER BY created_at DESC', [status])
      : await db.query('SELECT * FROM creator_submissions ORDER BY created_at DESC');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', requireAuth, async (req, res) => {
  const {
    name, handle, platform, asset_type, category, description, reason, base_price,
    avatar, banner, social_youtube, social_instagram, social_tiktok, social_twitch, social_spotify
  } = req.body;
  try {
    const id = uuid();
    await db.query(
      `INSERT INTO creator_submissions
        (id, name, handle, platform, asset_type, category, description, reason, base_price,
         avatar, banner, social_youtube, social_instagram, social_tiktok, social_twitch, social_spotify, submitted_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
      [
        id, name || null, handle || null, platform || null, asset_type || 'creator',
        category || null, description || null, reason || null, base_price || 10,
        avatar || null, banner || null,
        social_youtube || null, social_instagram || null, social_tiktok || null,
        social_twitch || null, social_spotify || null, req.user.id,
      ]
    );
    const { rows } = await db.query('SELECT * FROM creator_submissions WHERE id = $1', [id]);
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Update submission fields (admin editing before approve/deny)
router.patch('/:id', requireAdmin, async (req, res) => {
  const allowed = ['name','handle','platform','asset_type','category','description','reason',
    'base_price','avatar','banner','social_youtube','social_instagram','social_tiktok',
    'social_twitch','social_spotify'];
  const updates = [];
  const params = [];
  let idx = 1;
  for (const [k, v] of Object.entries(req.body)) {
    if (!allowed.includes(k)) continue;
    updates.push(`${k} = $${idx++}`);
    params.push(v);
  }
  if (updates.length === 0) return res.status(400).json({ error: 'Nothing to update' });
  params.push(req.params.id);
  try {
    await db.query(`UPDATE creator_submissions SET ${updates.join(', ')} WHERE id = $${idx}`, params);
    const { rows } = await db.query('SELECT * FROM creator_submissions WHERE id = $1', [req.params.id]);
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.patch('/:id/review', requireAdmin, async (req, res) => {
  const { status, reviewedBy } = req.body;
  try {
    await db.query(
      'UPDATE creator_submissions SET status = $1, reviewed_by = $2, reviewed_at = NOW() WHERE id = $3',
      [status, reviewedBy || req.user.id, req.params.id]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
