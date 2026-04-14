import api from '../lib/api.js';

export async function fetchProfile(userId) {
  try {
    return await api.get(`/api/profile/${userId}`);
  } catch (err) {
    console.warn('[DB] fetchProfile error:', err.message);
    return null;
  }
}

export async function updateProfile(userId, updates) {
  return api.patch(`/api/profile/${userId}`, updates);
}

export async function fetchAllUsers() {
  try {
    return await api.get('/api/admin/users');
  } catch (err) {
    console.warn('[DB] fetchAllUsers error:', err.message);
    return [];
  }
}

export async function setUserRole(targetUserId, newRole) {
  return api.post('/api/admin/set-role', { userId: targetUserId, role: newRole });
}

export async function fetchPortfolio(userId) {
  try {
    const rows = await api.get(`/api/portfolio/${userId}`);
    return (rows || []).map((row) => ({
      creatorId: row.creator_id,
      shares: parseFloat(row.shares),
      avgBuyPrice: parseFloat(row.avg_buy_price),
    }));
  } catch (err) {
    console.warn('[DB] fetchPortfolio error:', err.message);
    return [];
  }
}

export async function fetchTransactions(userId, limit = 50) {
  try {
    const rows = await api.get(`/api/transactions/${userId}?limit=${limit}`);
    return (rows || []).map((row) => ({
      id: row.id,
      creatorId: row.creator_id,
      type: row.type,
      shares: parseFloat(row.shares),
      price: parseFloat(row.price),
      total: parseFloat(row.total),
      timestamp: new Date(row.created_at).getTime(),
    }));
  } catch (err) {
    console.warn('[DB] fetchTransactions error:', err.message);
    return [];
  }
}

export async function executeTrade({ userId, creatorId, type, shares, price, total }) {
  const data = await api.post('/api/trade', { userId, creatorId, type, shares, price, total });
  if (!data?.success) throw new Error(data?.error || 'Trade failed');
  try {
    await insertLog(type === 'BUY' ? 'buy' : 'sell', `${type} ${shares.toFixed(4)} shares of ${creatorId}`, {
      creatorId, shares, price, total,
    });
  } catch (e) {
    console.warn('[DB] Failed to log trade:', e.message);
  }
  return data;
}

export async function fetchCreatorsFromDB() {
  try {
    return await api.get('/api/creators');
  } catch (err) {
    console.warn('[DB] fetchCreators error:', err.message);
    return null;
  }
}

export async function addCreator(creatorData) {
  const data = await api.post('/api/creators', creatorData);
  await insertLog('admin', `Added creator: ${creatorData.name}`, { creatorId: creatorData.id }).catch(() => {});
  return data;
}

export async function updateCreator(creatorId, updates) {
  const data = await api.patch(`/api/creators/${creatorId}`, updates);
  await insertLog('admin', `Updated creator: ${creatorId}`, { creatorId, updates: Object.keys(updates) }).catch(() => {});
  return data;
}

export async function deleteCreator(creatorId, creatorName) {
  await api.delete(`/api/creators/${creatorId}`);
  await insertLog('admin', `Deleted creator: ${creatorName || creatorId}`, { creatorId }).catch(() => {});
}

export async function insertLog(type, action, details = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    await api.post('/api/logs', { type, action, details });
  } catch (err) {
    console.warn('[DB] insertLog error:', err.message);
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchLogs(type = null, limit = 100) {
  try {
    const params = new URLSearchParams();
    if (type) params.set('type', type);
    params.set('limit', String(limit));
    return await api.get(`/api/logs?${params}`);
  } catch (err) {
    console.warn('[DB] fetchLogs error:', err.message);
    return [];
  }
}

export async function fetchLeaderboard(limit = 10) {
  try {
    const users = await api.get('/api/admin/users');
    return (users || [])
      .sort((a, b) => b.balance - a.balance)
      .slice(0, limit)
      .map(u => ({ username: u.username, balance: u.balance }));
  } catch (err) {
    console.warn('[DB] fetchLeaderboard error:', err.message);
    return [];
  }
}

export async function submitCreatorApplication(submission) {
  return api.post('/api/submissions', submission);
}

export async function fetchSubmissions(status = null) {
  try {
    const params = new URLSearchParams();
    if (status) params.set('status', status);
    return await api.get(`/api/submissions?${params}`);
  } catch (err) {
    console.warn('[DB] fetchSubmissions error:', err.message);
    return [];
  }
}

export async function reviewSubmission(id, status, reviewedBy) {
  return api.patch(`/api/submissions/${id}/review`, { status, reviewedBy });
}

export async function updateSubmission(id, fields) {
  return api.patch(`/api/submissions/${id}`, fields);
}
