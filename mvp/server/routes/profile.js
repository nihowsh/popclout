import { Router } from 'express';
import db from '../db.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.get('/:userId', requireAuth, (req, res) => {
  try {
    const profile = db.prepare(
      'SELECT id, username, email, balance, role, avatar_url, created_at, updated_at FROM profiles WHERE id = ?'
    ).get(req.params.userId);
    if (!profile) return res.status(404).json({ error: 'Profile not found' });
    res.json(profile);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.patch('/:userId', requireAuth, (req, res) => {
  if (req.user.id !== req.params.userId && req.user.role !== 'admin' && req.user.role !== 'owner') {
    return res.status(403).json({ error: 'Forbidden' });
  }
  const { username, avatar_url } = req.body;
  const updates = [];
  const params = [];
  if (username !== undefined) { updates.push('username = ?'); params.push(username); }
  if (avatar_url !== undefined) { updates.push('avatar_url = ?'); params.push(avatar_url); }
  if (updates.length === 0) return res.status(400).json({ error: 'Nothing to update' });
  updates.push("updated_at = datetime('now')");
  params.push(req.params.userId);
  try {
    db.prepare(`UPDATE profiles SET ${updates.join(', ')} WHERE id = ?`).run(...params);
    const profile = db.prepare(
      'SELECT id, username, email, balance, role, avatar_url, created_at, updated_at FROM profiles WHERE id = ?'
    ).get(req.params.userId);
    res.json(profile);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
