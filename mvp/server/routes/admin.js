import { Router } from 'express';
import db from '../db.js';
import { requireAdmin, requireOwner } from '../middleware/auth.js';

const router = Router();

router.get('/users', requireAdmin, (req, res) => {
  try {
    const rows = db.prepare(
      'SELECT id, username, email, balance, role, created_at FROM profiles ORDER BY created_at DESC'
    ).all();
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/set-role', requireOwner, (req, res) => {
  const { userId, role } = req.body;
  if (!['user', 'admin', 'owner'].includes(role)) {
    return res.status(400).json({ error: 'Invalid role' });
  }
  try {
    db.prepare("UPDATE profiles SET role = ?, updated_at = datetime('now') WHERE id = ?").run(role, userId);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
