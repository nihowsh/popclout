import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { v4 as uuid } from 'uuid';
import db from '../db.js';
import { createToken, requireAuth } from '../middleware/auth.js';

const router = Router();
const OWNER_EMAIL = 'xakky.plays@gmail.com';

router.post('/signup', async (req, res) => {
  const { email, password, username } = req.body;
  if (!email || !password || !username) {
    return res.status(400).json({ error: 'Email, password, and username are required.' });
  }
  if (username.trim().length < 3) {
    return res.status(400).json({ error: 'Username must be at least 3 characters.' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  }
  try {
    const { rows: existing } = await db.query(
      'SELECT id FROM profiles WHERE email = $1 OR username = $2',
      [email.toLowerCase().trim(), username.trim()]
    );
    if (existing.length > 0) {
      return res.status(400).json({ error: 'Email or username already in use.' });
    }
    const id = uuid();
    const passwordHash = await bcrypt.hash(password, 10);
    const role = email.toLowerCase().trim() === OWNER_EMAIL ? 'owner' : 'user';
    await db.query(
      'INSERT INTO profiles (id, username, email, password_hash, balance, role) VALUES ($1, $2, $3, $4, 1000.0, $5)',
      [id, username.trim(), email.toLowerCase().trim(), passwordHash, role]
    );
    const { rows } = await db.query(
      'SELECT id, username, email, balance, role, avatar_url, created_at, updated_at FROM profiles WHERE id = $1',
      [id]
    );
    const profile = rows[0];
    const token = createToken({ id, username: username.trim(), email: email.toLowerCase().trim(), role });
    res.json({ token, user: { id, username: username.trim(), email: email.toLowerCase().trim() }, profile });
  } catch (err) {
    console.error('[Auth] Signup error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }
  try {
    const { rows } = await db.query('SELECT * FROM profiles WHERE email = $1', [email.toLowerCase().trim()]);
    const profile = rows[0];
    if (!profile) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    const valid = await bcrypt.compare(password, profile.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    const { password_hash, ...safeProfile } = profile;
    const token = createToken({ id: profile.id, username: profile.username, email: profile.email, role: profile.role });
    res.json({
      token,
      user: { id: profile.id, username: profile.username, email: profile.email },
      profile: safeProfile,
    });
  } catch (err) {
    console.error('[Auth] Login error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

router.get('/me', requireAuth, async (req, res) => {
  try {
    const { rows } = await db.query(
      'SELECT id, username, email, balance, role, avatar_url, created_at, updated_at FROM profiles WHERE id = $1',
      [req.user.id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Profile not found' });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
