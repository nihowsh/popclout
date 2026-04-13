import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import db from '../db.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';

const router = Router();

router.get('/', requireAdmin, (req, res) => {
  const limit = Math.min(parseInt(req.query.limit) || 100, 500);
  const type = req.query.type || null;
  try {
    const rows = type
      ? db.prepare('SELECT * FROM logs WHERE type = ? ORDER BY created_at DESC LIMIT ?').all(type, limit)
      : db.prepare('SELECT * FROM logs ORDER BY created_at DESC LIMIT ?').all(limit);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', requireAuth, (req, res) => {
  const { type, action, details } = req.body;
  try {
    db.prepare('INSERT INTO logs (id, type, action, details) VALUES (?, ?, ?, ?)')
      .run(uuid(), type || 'admin', action || '', JSON.stringify(details || {}));
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
