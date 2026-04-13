import { Router } from 'express';
import db from '../db.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.get('/:userId', requireAuth, async (req, res) => {
  try {
    const { rows } = await db.query(
      'SELECT id, username, email, balance, role, avatar_url, created_at, updated_at FROM profiles WHERE id = $1',
      [req.params.userId]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Profile not found' });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.patch('/:userId', requireAuth, async (req, res) => {
  if (req.user.id !== req.params.userId && req.user.role !== 'admin' && req.user.role !== 'owner') {
    return res.status(403).json({ error: 'Forbidden' });
  }
  const { username, avatar_url } = req.body;
  const updates = [];
  const params = [];
  let idx = 1;
  if (username !== undefined) { updates.push(`username = $${idx++}`); params.push(username); }
  if (avatar_url !== undefined) { updates.push(`avatar_url = $${idx++}`); params.push(avatar_url); }
  if (updates.length === 0) return res.status(400).json({ error: 'Nothing to update' });
  updates.push(`updated_at = NOW()`);
  params.push(req.params.userId);
  try {
    await db.query(`UPDATE profiles SET ${updates.join(', ')} WHERE id = $${idx}`, params);
    const { rows } = await db.query(
      'SELECT id, username, email, balance, role, avatar_url, created_at, updated_at FROM profiles WHERE id = $1',
      [req.params.userId]
    );
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
