import { Router } from 'express';
import * as oidcClient from 'openid-client';
import passport from 'passport';
import db from '../db.js';
import { createToken } from '../middleware/auth.js';

const router = Router();

const OWNER_EMAIL = 'xakky.plays@gmail.com';

// Cache the OIDC config discovery (it doesn't change)
let oidcConfig = null;
async function getOidcConfig() {
  if (!oidcConfig) {
    oidcConfig = await oidcClient.discovery(
      new URL('https://replit.com/oidc'),
      process.env.REPL_ID
    );
  }
  return oidcConfig;
}

// Track registered strategies per hostname
const registeredStrategies = new Set();
function ensureStrategy(hostname) {
  if (registeredStrategies.has(hostname)) return;

  const { Strategy } = oidcClient.passport || {};
  // Use passport-openidconnect instead if oidcClient.passport is unavailable
  registeredStrategies.add(hostname);
}

// Step 1: Redirect to Replit OIDC
router.get('/replit', async (req, res) => {
  try {
    const config = await getOidcConfig();
    const domain = req.hostname;
    const callbackURL = `https://${domain}/api/auth/replit/callback`;

    const { code_verifier, state } = await setupPKCE(req);

    const params = new URLSearchParams({
      client_id: process.env.REPL_ID,
      redirect_uri: callbackURL,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      code_challenge: await generateCodeChallenge(code_verifier),
      code_challenge_method: 'S256',
    });

    const authUrl = `${config.serverMetadata().authorization_endpoint}?${params}`;
    res.redirect(authUrl);
  } catch (err) {
    console.error('[ReplitAuth] Redirect error:', err.message);
    res.redirect(`/login?error=${encodeURIComponent('Replit login unavailable. Please try again.')}`);
  }
});

// Step 2: Replit OIDC callback
router.get('/replit/callback', async (req, res) => {
  const { code, state, error: oidcError } = req.query;

  if (oidcError) {
    return res.redirect(`/login?error=${encodeURIComponent('Replit sign-in was cancelled.')}`);
  }

  if (!state || state !== req.session.oidcState) {
    return res.redirect(`/login?error=${encodeURIComponent('Invalid auth state. Please try again.')}`);
  }

  const code_verifier = req.session.codeVerifier;
  delete req.session.oidcState;
  delete req.session.codeVerifier;

  try {
    const config = await getOidcConfig();
    const domain = req.hostname;
    const callbackURL = `https://${domain}/api/auth/replit/callback`;

    // Exchange code for tokens
    const tokenRes = await fetch(config.serverMetadata().token_endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: process.env.REPL_ID,
        code,
        redirect_uri: callbackURL,
        code_verifier,
      }),
    });

    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || tokenData.error) {
      throw new Error(tokenData.error_description || 'Token exchange failed');
    }

    // Decode the ID token claims (no signature verification needed — we trust Replit's OP)
    const claims = parseJwt(tokenData.id_token);
    if (!claims?.sub) throw new Error('No user info in token');

    const email = (claims.email || '').toLowerCase().trim();
    const username = claims.name || claims.preferred_username || email.split('@')[0] || `user_${claims.sub.slice(0, 8)}`;
    const avatarUrl = claims.profile_image_url || null;
    const role = email === OWNER_EMAIL ? 'owner' : 'user';

    // Find or create user in our profiles table using the Replit sub as ID anchor
    let { rows } = await db.query('SELECT * FROM profiles WHERE replit_id = $1', [claims.sub]);
    let profile = rows[0];

    if (!profile && email) {
      // Check if user exists by email (e.g., they signed up with email before)
      ({ rows } = await db.query('SELECT * FROM profiles WHERE email = $1', [email]));
      profile = rows[0];
      if (profile) {
        // Link the replit_id to existing account
        await db.query('UPDATE profiles SET replit_id = $1, updated_at = NOW() WHERE id = $2', [claims.sub, profile.id]);
        profile.replit_id = claims.sub;
      }
    }

    if (!profile) {
      // Create new user
      const { v4: uuid } = await import('uuid');
      const id = uuid();
      const safeUsername = username.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 20) || `user${id.slice(0, 6)}`;
      // Check username uniqueness
      let finalUsername = safeUsername;
      const { rows: existing } = await db.query('SELECT id FROM profiles WHERE username = $1', [safeUsername]);
      if (existing.length > 0) finalUsername = safeUsername + '_' + id.slice(0, 4);

      await db.query(
        'INSERT INTO profiles (id, username, email, password_hash, balance, role, avatar_url, replit_id) VALUES ($1,$2,$3,$4,1000.0,$5,$6,$7)',
        [id, finalUsername, email || null, '', role, avatarUrl, claims.sub]
      );
      ({ rows } = await db.query('SELECT * FROM profiles WHERE id = $1', [id]));
      profile = rows[0];
    } else {
      // Update avatar and role if needed
      const updates = [];
      const params = [];
      let i = 1;
      if (avatarUrl && !profile.avatar_url) { updates.push(`avatar_url = $${i++}`); params.push(avatarUrl); }
      if (role === 'owner' && profile.role !== 'owner') { updates.push(`role = $${i++}`); params.push('owner'); }
      if (updates.length) {
        params.push(profile.id);
        await db.query(`UPDATE profiles SET ${updates.join(', ')}, updated_at = NOW() WHERE id = $${i}`, params);
        if (role === 'owner') profile.role = 'owner';
        if (avatarUrl && !profile.avatar_url) profile.avatar_url = avatarUrl;
      }
    }

    const token = createToken({
      id: profile.id,
      username: profile.username,
      email: profile.email,
      role: profile.role,
    });

    res.redirect(`/auth/callback?token=${encodeURIComponent(token)}`);
  } catch (err) {
    console.error('[ReplitAuth] Callback error:', err.message);
    res.redirect(`/login?error=${encodeURIComponent('Replit sign-in failed. Please try again.')}`);
  }
});

// --- PKCE Helpers ---
async function setupPKCE(req) {
  const array = new Uint8Array(32);
  crypto.getRandomValues(array);
  const code_verifier = base64url(array);

  const stateArray = new Uint8Array(16);
  crypto.getRandomValues(stateArray);
  const state = base64url(stateArray);

  req.session.codeVerifier = code_verifier;
  req.session.oidcState = state;
  await new Promise((resolve, reject) => req.session.save(err => err ? reject(err) : resolve()));

  return { code_verifier, state };
}

async function generateCodeChallenge(verifier) {
  const encoder = new TextEncoder();
  const data = encoder.encode(verifier);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return base64url(new Uint8Array(digest));
}

function base64url(buffer) {
  return Buffer.from(buffer).toString('base64url');
}

function parseJwt(token) {
  try {
    const [, payload] = token.split('.');
    return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

export default router;
