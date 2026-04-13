import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import db from '../db.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';

const router = Router();

router.get('/', requireAdmin, (req, res) => {
  const status = req.query.status || null;
  try {
    const rows = status
      ? db.prepare('SELECT * FROM creator_submissions WHERE status = ? ORDER BY created_at DESC').all(status)
      : db.prepare('SELECT * FROM creator_submissions ORDER BY created_at DESC').all();
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', requireAuth, (req, res) => {
  const { name, handle, platform, reason } = req.body;
  try {
    const id = uuid();
    db.prepare(
      'INSERT INTO creator_submissions (id, name, handle, platform, reason, submitted_by) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(id, name || null, handle || null, platform || null, reason || null, req.user.id);
    const row = db.prepare('SELECT * FROM creator_submissions WHERE id = ?').get(id);
    res.json(row);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.patch('/:id/review', requireAdmin, (req, res) => {
  const { status, reviewedBy } = req.body;
  try {
    db.prepare(
      "UPDATE creator_submissions SET status = ?, reviewed_by = ?, reviewed_at = datetime('now') WHERE id = ?"
    ).run(status, reviewedBy || req.user.id, req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
