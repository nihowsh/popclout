import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import db from '../db.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';

const router = Router();

router.get('/', requireAdmin, async (req, res) => {
  const limit = Math.min(parseInt(req.query.limit) || 100, 500);
  const type = req.query.type || null;
  try {
    const { rows } = type
      ? await db.query('SELECT * FROM logs WHERE type = $1 ORDER BY created_at DESC LIMIT $2', [type, limit])
      : await db.query('SELECT * FROM logs ORDER BY created_at DESC LIMIT $1', [limit]);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', requireAuth, async (req, res) => {
  const { type, action, details } = req.body;
  try {
    await db.query(
      'INSERT INTO logs (id, type, action, details) VALUES ($1, $2, $3, $4)',
      [uuid(), type || 'admin', action || '', JSON.stringify(details || {})]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
