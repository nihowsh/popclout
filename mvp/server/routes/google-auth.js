import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import bcrypt from 'bcryptjs';
import db from '../db.js';
import { createToken } from '../middleware/auth.js';

const router = Router();

const OWNER_EMAIL = 'xakky.plays@gmail.com';

function getGoogleConfig() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const domain = process.env.REPLIT_DEV_DOMAIN || process.env.REPLIT_DOMAINS?.split(',')[0];
  const redirectUri = domain
    ? `https://${domain}/api/auth/google/callback`
    : `http://localhost:5000/api/auth/google/callback`;
  return { clientId, clientSecret, redirectUri };
}

// Step 1: Redirect to Google
router.get('/google', (req, res) => {
  const { clientId, redirectUri } = getGoogleConfig();
  if (!clientId) {
    return res.redirect(`/login?error=${encodeURIComponent('Google login is not configured yet.')}`);
  }

  const state = uuid();
  req.session.oauthState = state;

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    access_type: 'online',
    prompt: 'select_account',
  });

  res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
});

// Step 2: Google callback
router.get('/google/callback', async (req, res) => {
  const { code, state, error } = req.query;

  if (error) {
    return res.redirect(`/login?error=${encodeURIComponent('Google sign-in was cancelled.')}`);
  }

  if (!state || state !== req.session.oauthState) {
    return res.redirect(`/login?error=${encodeURIComponent('Invalid auth state. Please try again.')}`);
  }

  delete req.session.oauthState;

  const { clientId, clientSecret, redirectUri } = getGoogleConfig();

  try {
    // Exchange code for tokens
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    });

    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || tokenData.error) {
      throw new Error(tokenData.error_description || 'Failed to exchange code');
    }

    // Get user info from Google
    const userRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const googleUser = await userRes.json();
    if (!googleUser.email) throw new Error('Could not get email from Google');

    const email = googleUser.email.toLowerCase().trim();
    const role = email === OWNER_EMAIL ? 'owner' : 'user';
    const displayName = googleUser.name || googleUser.given_name || email.split('@')[0];
    const avatarUrl = googleUser.picture || null;

    // Find or create user
    let { rows } = await db.query('SELECT * FROM profiles WHERE email = $1', [email]);
    let profile = rows[0];

    if (!profile) {
      // New user: create profile
      const id = uuid();
      const username = displayName.replace(/\s+/g, '').toLowerCase().slice(0, 20) + '_' + id.slice(0, 4);
      const passwordHash = await bcrypt.hash(uuid(), 10); // random password, can't be used
      await db.query(
        'INSERT INTO profiles (id, username, email, password_hash, balance, role, avatar_url) VALUES ($1,$2,$3,$4,1000.0,$5,$6)',
        [id, username, email, passwordHash, role, avatarUrl]
      );
      ({ rows } = await db.query('SELECT * FROM profiles WHERE id = $1', [id]));
      profile = rows[0];
    } else {
      // Update avatar from Google if not set
      if (avatarUrl && !profile.avatar_url) {
        await db.query('UPDATE profiles SET avatar_url = $1, updated_at = NOW() WHERE id = $2', [avatarUrl, profile.id]);
        profile.avatar_url = avatarUrl;
      }
      // Ensure owner role if needed
      if (role === 'owner' && profile.role !== 'owner') {
        await db.query("UPDATE profiles SET role = 'owner', updated_at = NOW() WHERE id = $1", [profile.id]);
        profile.role = 'owner';
      }
    }

    const token = createToken({
      id: profile.id,
      username: profile.username,
      email: profile.email,
      role: profile.role,
    });

    // Redirect frontend with token
    res.redirect(`/auth/callback?token=${encodeURIComponent(token)}`);
  } catch (err) {
    console.error('[GoogleAuth] Error:', err.message);
    res.redirect(`/login?error=${encodeURIComponent('Google sign-in failed. Please try again.')}`);
  }
});

export default router;
