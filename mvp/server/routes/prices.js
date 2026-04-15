import { Router } from 'express';
import db from '../db.js';

const router = Router();

router.get('/', async (req, res) => {
  try {
    const { rows } = await db.query('SELECT creator_id, current_price FROM creator_prices');
    const priceMap = {};
    for (const row of rows) {
      priceMap[row.creator_id] = parseFloat(row.current_price);
    }
    res.json(priceMap);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async (req, res) => {
  const prices = req.body;
  if (!prices || typeof prices !== 'object') {
    return res.status(400).json({ error: 'Expected { creatorId: price } map' });
  }
  try {
    const entries = Object.entries(prices).filter(([, v]) => typeof v === 'number' && isFinite(v) && v > 0);
    if (entries.length === 0) return res.json({ saved: 0 });

    const values = entries.map(([id, price], i) =>
      `($${i * 2 + 1}, $${i * 2 + 2}, NOW())`
    ).join(', ');
    const params = entries.flatMap(([id, price]) => [id, price]);

    await db.query(
      `INSERT INTO creator_prices (creator_id, current_price, updated_at)
       VALUES ${values}
       ON CONFLICT (creator_id) DO UPDATE
         SET current_price = EXCLUDED.current_price, updated_at = NOW()`,
      params
    );
    res.json({ saved: entries.length });
  } catch (err) {
    console.error('[Prices] Save error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

export default router;
