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
  const { name, handle, platform, reason } = req.body;
  try {
    const id = uuid();
    await db.query(
      'INSERT INTO creator_submissions (id, name, handle, platform, reason, submitted_by) VALUES ($1, $2, $3, $4, $5, $6)',
      [id, name || null, handle || null, platform || null, reason || null, req.user.id]
    );
    const { rows } = await db.query('SELECT * FROM creator_submissions WHERE id = $1', [id]);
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
