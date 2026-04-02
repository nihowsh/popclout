// Database service — all Supabase CRUD operations
// Handles profiles, portfolios, transactions, creators, logs, and roles

import { supabase } from '../lib/supabase';

// ─── Profile ───────────────────────────────────────

/** Fetch the current user's profile (balance, username, role, etc.) */
export async function fetchProfile(userId) {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .single();

  if (error) {
    console.warn('[DB] fetchProfile error:', error.message);
    return null;
  }
  return data;
}

/** Update username or avatar */
export async function updateProfile(userId, updates) {
  const { data, error } = await supabase
    .from('profiles')
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq('id', userId)
    .select()
    .single();

  if (error) throw new Error(error.message);
  return data;
}

/** Fetch all users (owner only — uses server-side admin proxy to bypass RLS) */
export async function fetchAllUsers() {
  try {
    const res = await fetch('/api/admin/users');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    return data || [];
  } catch (err) {
    console.warn('[DB] fetchAllUsers via proxy failed:', err.message);
    // Fallback: try Supabase directly (may fail due to RLS)
    const { data, error } = await supabase
      .from('profiles')
      .select('id, username, role, balance, created_at')
      .order('created_at', { ascending: false });
    if (error) {
      console.warn('[DB] fetchAllUsers direct error:', error.message);
      return [];
    }
    return data || [];
  }
}

/** Set user role (owner only — uses server-side admin proxy) */
export async function setUserRole(targetUserId, newRole) {
  try {
    const res = await fetch('/api/admin/set-role', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: targetUserId, role: newRole }),
    });
    const data = await res.json();
    if (data.error) throw new Error(data.error);
  } catch (err) {
    // Fallback to RPC
    const { error } = await supabase.rpc('set_user_role', {
      target_user_id: targetUserId,
      new_role: newRole,
    });
    if (error) throw new Error(error.message);
  }
}

// ─── Portfolio ─────────────────────────────────────

/** Fetch all holdings for a user */
export async function fetchPortfolio(userId) {
  const { data, error } = await supabase
    .from('portfolios')
    .select('*')
    .eq('user_id', userId);

  if (error) {
    console.warn('[DB] fetchPortfolio error:', error.message);
    return [];
  }
  // Map to app format
  return (data || []).map((row) => ({
    creatorId: row.creator_id,
    shares: parseFloat(row.shares),
    avgBuyPrice: parseFloat(row.avg_buy_price),
  }));
}

// ─── Transactions ──────────────────────────────────

/** Fetch trade history for a user (most recent first) */
export async function fetchTransactions(userId, limit = 50) {
  const { data, error } = await supabase
    .from('transactions')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    console.warn('[DB] fetchTransactions error:', error.message);
    return [];
  }
  // Map to app format
  return (data || []).map((row) => ({
    id: row.id,
    creatorId: row.creator_id,
    type: row.type,
    shares: parseFloat(row.shares),
    price: parseFloat(row.price),
    total: parseFloat(row.total),
    timestamp: new Date(row.created_at).getTime(),
  }));
}

// ─── Trade Execution (Atomic via DB function) ──────

/**
 * Execute a buy or sell trade atomically via the Supabase RPC function.
 */
export async function executeTrade({ userId, creatorId, type, shares, price, total }) {
  const { data, error } = await supabase.rpc('execute_trade', {
    p_user_id: userId,
    p_creator_id: creatorId,
    p_type: type,
    p_shares: shares,
    p_price: price,
    p_total: total,
  });

  if (error) {
    console.error('[DB] executeTrade RPC error:', error.message);
    throw new Error(error.message);
  }

  if (!data?.success) {
    throw new Error(data?.error || 'Trade failed');
  }

  // Log the trade
  try {
    await insertLog(type === 'BUY' ? 'buy' : 'sell', `${type} ${shares.toFixed(4)} shares of ${creatorId}`, {
      creatorId,
      shares,
      price,
      total,
    });
  } catch (e) {
    console.warn('[DB] Failed to log trade:', e.message);
  }

  return data;
}

// ─── Creators (Admin CRUD) ─────────────────────────

/** Fetch all creators from Supabase */
export async function fetchCreatorsFromDB() {
  const { data, error } = await supabase
    .from('creators')
    .select('*')
    .order('created_at', { ascending: true });

  if (error) {
    console.warn('[DB] fetchCreators error:', error.message);
    return null; // null = table doesn't exist or error, fall back to seed
  }
  return data || [];
}

/** Add a new creator (admin/owner only — uses server-side admin proxy) */
export async function addCreator(creatorData) {
  try {
    const res = await fetch('/api/admin/creators/add', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(creatorData),
    });
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    await insertLog('admin', `Added creator: ${creatorData.name}`, { creatorId: creatorData.id, name: creatorData.name, type: creatorData.asset_type }).catch(() => {});
    return data;
  } catch (err) {
    // Fallback to direct Supabase
    const { data, error } = await supabase.from('creators').insert(creatorData).select().single();
    if (error) throw new Error(error.message);
    await insertLog('admin', `Added creator: ${creatorData.name}`, { creatorId: creatorData.id }).catch(() => {});
    return data;
  }
}

/** Update a creator (admin/owner only — uses server-side admin proxy with upsert) */
export async function updateCreator(creatorId, updates) {
  try {
    const res = await fetch('/api/admin/creators/update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: creatorId, ...updates }),
    });
    const text = await res.text();
    let data = {};
    try { data = JSON.parse(text); } catch { data = { success: true }; }
    if (data.error) throw new Error(data.error);
    await insertLog('admin', `Updated creator: ${creatorId}`, { creatorId, updates: Object.keys(updates) }).catch(() => {});
    return data;
  } catch (err) {
    // Fallback: try direct Supabase upsert
    const { data, error } = await supabase.from('creators')
      .upsert({ id: creatorId, ...updates, updated_at: new Date().toISOString() })
      .select().single();
    if (error) throw new Error(error.message);
    await insertLog('admin', `Updated creator: ${creatorId}`, { creatorId }).catch(() => {});
    return data;
  }
}

/** Delete a creator (admin/owner only — uses server-side admin proxy) */
export async function deleteCreator(creatorId, creatorName) {
  try {
    const res = await fetch('/api/admin/creators/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: creatorId }),
    });
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    await insertLog('admin', `Deleted creator: ${creatorName || creatorId}`, { creatorId }).catch(() => {});
  } catch (err) {
    const { error } = await supabase.from('creators').delete().eq('id', creatorId);
    if (error) throw new Error(error.message);
    await insertLog('admin', `Deleted creator: ${creatorName || creatorId}`, { creatorId }).catch(() => {});
  }
}

// ─── Logs ──────────────────────────────────────────

/** Insert a log entry (uses admin proxy to bypass RLS, with timeout) */
export async function insertLog(type, action, details = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    await fetch('/api/admin/logs/add', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type, action, details }),
      signal: controller.signal,
    });
  } catch (err) {
    console.warn('[DB] insertLog error:', err.message);
  } finally {
    clearTimeout(timeout);
  }
}

/** Fetch logs (admin/owner only — uses server-side admin proxy) */
export async function fetchLogs(type = null, limit = 100) {
  try {
    const params = new URLSearchParams();
    if (type) params.set('type', type);
    params.set('limit', String(limit));
    const res = await fetch(`/api/admin/logs?${params}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    return data || [];
  } catch (err) {
    console.warn('[DB] fetchLogs via proxy failed:', err.message);
    // Fallback: try Supabase directly
    let query = supabase.from('logs').select('*').order('created_at', { ascending: false }).limit(limit);
    if (type) query = query.eq('type', type);
    const { data, error } = await query;
    if (error) {
      console.warn('[DB] fetchLogs direct error:', error.message);
      return [];
    }
    return data || [];
  }
}

// ─── Leaderboard (optional — public read) ──────────

/** Get top traders by balance (for future leaderboard feature) */
export async function fetchLeaderboard(limit = 10) {
  const { data, error } = await supabase
    .from('profiles')
    .select('username, balance')
    .order('balance', { ascending: false })
    .limit(limit);

  if (error) {
    console.warn('[DB] fetchLeaderboard error:', error.message);
    return [];
  }
  return data || [];
}

// ─── Creator Submissions (Applications) ──────────────

/** Submit a creator application (any user) */
export async function submitCreatorApplication(submission) {
  // Use admin proxy to bypass RLS issues
  try {
    const res = await fetch('/api/admin/submissions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(submission),
    });
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    return data;
  } catch (err) {
    // Fallback to direct Supabase
    const { data, error } = await supabase.from('creator_submissions').insert(submission).select().single();
    if (error) throw new Error(error.message);
    return data;
  }
}

/** Fetch submissions (admin sees all, users see own) */
export async function fetchSubmissions(status = null) {
  try {
    const params = new URLSearchParams();
    if (status) params.set('status', status);
    const res = await fetch(`/api/admin/submissions?${params}`);
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    return data || [];
  } catch (err) {
    console.warn('[DB] fetchSubmissions via proxy failed:', err.message);
    let query = supabase.from('creator_submissions').select('*').order('created_at', { ascending: false });
    if (status) query = query.eq('status', status);
    const { data, error } = await query;
    if (error) { console.warn('[DB] fetchSubmissions error:', error.message); return []; }
    return data || [];
  }
}

/** Review a submission (admin only) */
export async function reviewSubmission(id, status, reviewedBy) {
  try {
    const res = await fetch('/api/admin/submissions/review', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status, reviewedBy }),
    });
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    return data;
  } catch (err) {
    const { error } = await supabase.from('creator_submissions').update({ status, reviewed_by: reviewedBy, reviewed_at: new Date().toISOString() }).eq('id', id);
    if (error) throw new Error(error.message);
  }
}
