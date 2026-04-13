import { Router } from 'express';
import db from '../db.js';
import { requireAdmin, requireOwner } from '../middleware/auth.js';

const router = Router();

router.get('/users', requireAdmin, async (req, res) => {
  try {
    const { rows } = await db.query(
      'SELECT id, username, email, balance, role, created_at FROM profiles ORDER BY created_at DESC'
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/set-role', requireOwner, async (req, res) => {
  const { userId, role } = req.body;
  if (!['user', 'admin', 'owner'].includes(role)) {
    return res.status(400).json({ error: 'Invalid role' });
  }
  try {
    await db.query('UPDATE profiles SET role = $1, updated_at = NOW() WHERE id = $2', [role, userId]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
