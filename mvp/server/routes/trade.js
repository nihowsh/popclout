import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import db from '../db.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.post('/', requireAuth, async (req, res) => {
  const { userId, creatorId, type, shares, price, total } = req.body;
  if (req.user.id !== userId) return res.status(403).json({ error: 'Forbidden' });
  if (!userId || !creatorId || !type || !shares || !price || !total) {
    return res.status(400).json({ error: 'Missing required trade fields' });
  }
  if (!['BUY', 'SELL'].includes(type)) {
    return res.status(400).json({ error: 'Invalid trade type' });
  }

  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');

    const { rows: profileRows } = await client.query(
      'SELECT balance FROM profiles WHERE id = $1', [userId]
    );
    const profile = profileRows[0];
    if (!profile) throw new Error('User not found');

    if (type === 'BUY') {
      if (profile.balance < total) throw new Error('Insufficient balance');
      const newBalance = profile.balance - total;
      await client.query('UPDATE profiles SET balance = $1, updated_at = NOW() WHERE id = $2', [newBalance, userId]);

      const { rows: holdingRows } = await client.query(
        'SELECT shares, avg_buy_price FROM portfolios WHERE user_id = $1 AND creator_id = $2',
        [userId, creatorId]
      );
      const existing = holdingRows[0];

      if (existing) {
        const totalShares = existing.shares + shares;
        const totalCost = existing.shares * existing.avg_buy_price + total;
        await client.query(
          'UPDATE portfolios SET shares = $1, avg_buy_price = $2, updated_at = NOW() WHERE user_id = $3 AND creator_id = $4',
          [totalShares, totalCost / totalShares, userId, creatorId]
        );
      } else {
        await client.query(
          'INSERT INTO portfolios (id, user_id, creator_id, shares, avg_buy_price) VALUES ($1, $2, $3, $4, $5)',
          [uuid(), userId, creatorId, shares, price]
        );
      }

      await client.query(
        'INSERT INTO transactions (id, user_id, creator_id, type, shares, price, total) VALUES ($1, $2, $3, $4, $5, $6, $7)',
        [uuid(), userId, creatorId, type, shares, price, total]
      );

      await client.query('COMMIT');
      res.json({ success: true, balance: newBalance });
    } else if (type === 'SELL') {
      const { rows: holdingRows } = await client.query(
        'SELECT shares FROM portfolios WHERE user_id = $1 AND creator_id = $2',
        [userId, creatorId]
      );
      const holding = holdingRows[0];
      if (!holding || holding.shares < shares) throw new Error('Insufficient shares');

      const newBalance = profile.balance + total;
      await client.query('UPDATE profiles SET balance = $1, updated_at = NOW() WHERE id = $2', [newBalance, userId]);

      const remainingShares = holding.shares - shares;
      if (remainingShares < 0.0001) {
        await client.query('DELETE FROM portfolios WHERE user_id = $1 AND creator_id = $2', [userId, creatorId]);
      } else {
        await client.query(
          'UPDATE portfolios SET shares = $1, updated_at = NOW() WHERE user_id = $2 AND creator_id = $3',
          [remainingShares, userId, creatorId]
        );
      }

      await client.query(
        'INSERT INTO transactions (id, user_id, creator_id, type, shares, price, total) VALUES ($1, $2, $3, $4, $5, $6, $7)',
        [uuid(), userId, creatorId, type, shares, price, total]
      );

      await client.query('COMMIT');
      res.json({ success: true, balance: newBalance });
    }
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[Trade] Error:', err.message);
    res.status(400).json({ error: err.message });
  } finally {
    client.release();
  }
});

export default router;
