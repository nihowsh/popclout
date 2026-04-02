import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../hooks/useAuth';
import { Navigate } from 'react-router-dom';
import { fetchLogs } from '../services/database';

const LOG_TABS = [
  { id: null, label: 'All', icon: 'list' },
  { id: 'buy', label: 'Buy', icon: 'trending_up' },
  { id: 'sell', label: 'Sell', icon: 'trending_down' },
  { id: 'account', label: 'Accounts', icon: 'person' },
  { id: 'admin', label: 'Admin', icon: 'admin_panel_settings' },
  { id: 'system', label: 'System', icon: 'settings' },
];

const TYPE_COLORS = {
  buy: 'bg-green-500/20 text-green-400',
  sell: 'bg-red-500/20 text-red-400',
  account: 'bg-blue-500/20 text-blue-400',
  admin: 'bg-amber-500/20 text-amber-400',
  system: 'bg-purple-500/20 text-purple-400',
};

function formatTime(ts) {
  const d = new Date(ts);
  const now = new Date();
  const diffMs = now - d;
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  return d.toLocaleDateString();
}

export default function LogsPage() {
  const { isAdmin } = useAuth();
  const [activeTab, setActiveTab] = useState(null);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  // Redirect non-admins
  if (!isAdmin) return <Navigate to="/dashboard" replace />;

  const [error, setError] = useState(null);

  const loadLogs = useCallback(async (type) => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchLogs(type, 200);
      setLogs(data);
    } catch (err) {
      console.warn('[Logs] Failed to load:', err.message);
      setError(err.message);
      setLogs([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLogs(activeTab);
  }, [activeTab, loadLogs]);

  return (
    <div className="pt-24 pb-32 px-4 md:px-10 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <span className="material-symbols-outlined text-3xl text-primary" style={{ fontVariationSettings: "'FILL' 1" }}>receipt_long</span>
        <h1 className="font-headline font-black text-2xl md:text-3xl tracking-tight">Logs</h1>
        <span className="text-on-surface-variant text-sm">{logs.length} entries</span>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 mb-6 overflow-x-auto pb-2">
        {LOG_TABS.map(t => (
          <button
            key={t.id || 'all'}
            onClick={() => setActiveTab(t.id)}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap transition-all ${
              activeTab === t.id ? 'bg-primary text-black' : 'bg-surface-container-high text-on-surface-variant hover:bg-surface-container-highest'
            }`}
          >
            <span className="material-symbols-outlined text-sm">{t.icon}</span>
            {t.label}
          </button>
        ))}
      </div>

      {/* Log entries */}
      {loading ? (
        <div className="text-center py-12 text-on-surface-variant">
          <span className="material-symbols-outlined text-3xl animate-spin block mb-2">progress_activity</span>
          Loading logs...
        </div>
      ) : error ? (
        <div className="text-center py-12">
          <span className="material-symbols-outlined text-5xl text-error mb-2 block">error</span>
          <p className="text-error font-bold mb-1">Failed to load logs</p>
          <p className="text-on-surface-variant text-sm mb-4">{error}</p>
          <p className="text-on-surface-variant text-xs">Make sure you've run the database setup SQL in Supabase.</p>
          <button onClick={() => loadLogs(activeTab)} className="mt-4 px-4 py-2 bg-primary text-black rounded-full text-sm font-bold">Retry</button>
        </div>
      ) : logs.length === 0 ? (
        <div className="text-center py-12">
          <span className="material-symbols-outlined text-5xl text-on-surface-variant mb-2 block">inbox</span>
          <p className="text-on-surface-variant">No logs found</p>
        </div>
      ) : (
        <div className="space-y-2">
          {logs.map(log => (
            <div key={log.id} className="flex items-start gap-3 bg-surface-container rounded-xl p-4 border border-outline-variant/10">
              {/* Type badge */}
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider shrink-0 mt-0.5 ${TYPE_COLORS[log.type] || 'bg-surface-container-high text-on-surface-variant'}`}>
                {log.type}
              </span>
              {/* Content */}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium">{log.action}</p>
                {log.details && Object.keys(log.details).length > 0 && (
                  <p className="text-on-surface-variant text-xs mt-1 truncate">
                    {Object.entries(log.details).map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`).join(' · ')}
                  </p>
                )}
              </div>
              {/* Time */}
              <span className="text-on-surface-variant text-xs shrink-0">{formatTime(log.created_at)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
