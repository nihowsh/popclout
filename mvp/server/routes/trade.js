import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import db from '../db.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.post('/', requireAuth, (req, res) => {
  const { userId, creatorId, type, shares, price, total } = req.body;
  if (req.user.id !== userId) return res.status(403).json({ error: 'Forbidden' });
  if (!userId || !creatorId || !type || !shares || !price || !total) {
    return res.status(400).json({ error: 'Missing required trade fields' });
  }
  if (!['BUY', 'SELL'].includes(type)) {
    return res.status(400).json({ error: 'Invalid trade type' });
  }

  const executeTrade = db.transaction(() => {
    const profile = db.prepare('SELECT balance FROM profiles WHERE id = ?').get(userId);
    if (!profile) throw new Error('User not found');

    if (type === 'BUY') {
      if (profile.balance < total) throw new Error('Insufficient balance');
      const newBalance = profile.balance - total;
      db.prepare("UPDATE profiles SET balance = ?, updated_at = datetime('now') WHERE id = ?")
        .run(newBalance, userId);

      const existing = db.prepare(
        'SELECT shares, avg_buy_price FROM portfolios WHERE user_id = ? AND creator_id = ?'
      ).get(userId, creatorId);

      if (existing) {
        const totalShares = existing.shares + shares;
        const totalCost = existing.shares * existing.avg_buy_price + total;
        db.prepare(
          "UPDATE portfolios SET shares = ?, avg_buy_price = ?, updated_at = datetime('now') WHERE user_id = ? AND creator_id = ?"
        ).run(totalShares, totalCost / totalShares, userId, creatorId);
      } else {
        db.prepare(
          'INSERT INTO portfolios (id, user_id, creator_id, shares, avg_buy_price) VALUES (?, ?, ?, ?, ?)'
        ).run(uuid(), userId, creatorId, shares, price);
      }

      db.prepare(
        'INSERT INTO transactions (id, user_id, creator_id, type, shares, price, total) VALUES (?, ?, ?, ?, ?, ?, ?)'
      ).run(uuid(), userId, creatorId, type, shares, price, total);

      return { success: true, balance: newBalance };
    }

    if (type === 'SELL') {
      const holding = db.prepare(
        'SELECT shares FROM portfolios WHERE user_id = ? AND creator_id = ?'
      ).get(userId, creatorId);
      if (!holding || holding.shares < shares) throw new Error('Insufficient shares');

      const newBalance = profile.balance + total;
      db.prepare("UPDATE profiles SET balance = ?, updated_at = datetime('now') WHERE id = ?")
        .run(newBalance, userId);

      const remainingShares = holding.shares - shares;
      if (remainingShares < 0.0001) {
        db.prepare('DELETE FROM portfolios WHERE user_id = ? AND creator_id = ?').run(userId, creatorId);
      } else {
        db.prepare(
          "UPDATE portfolios SET shares = ?, updated_at = datetime('now') WHERE user_id = ? AND creator_id = ?"
        ).run(remainingShares, userId, creatorId);
      }

      db.prepare(
        'INSERT INTO transactions (id, user_id, creator_id, type, shares, price, total) VALUES (?, ?, ?, ?, ?, ?, ?)'
      ).run(uuid(), userId, creatorId, type, shares, price, total);

      return { success: true, balance: newBalance };
    }
  });

  try {
    const result = executeTrade();
    res.json(result);
  } catch (err) {
    console.error('[Trade] Error:', err.message);
    res.status(400).json({ error: err.message });
  }
});

export default router;
