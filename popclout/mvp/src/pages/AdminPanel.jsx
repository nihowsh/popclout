import { useState, useEffect } from 'react';
import { useAuth } from '../hooks/useAuth';
import { useStore } from '../store/useStore';
import { Navigate } from 'react-router-dom';
import { addCreator, updateCreator, deleteCreator, fetchAllUsers, setUserRole, insertLog, fetchSubmissions, reviewSubmission } from '../services/database';

const ASSET_TYPES = ['creator', 'artist', 'actor', 'athlete'];
const CATEGORIES = ['Entertainment', 'Comedy', 'Comedy/Roast', 'Gaming', 'Gaming/Streaming', 'Gaming/Entertainment', 'Music', 'Bollywood', 'Hollywood', 'Cricket', 'Football', 'Basketball'];

const emptyForm = {
  name: '',
  handle: '',
  asset_type: 'creator',
  category: 'Entertainment',
  description: '',
  base_price: '10',
  avatar: '',
  banner: '',
  banner_gradient: 'from-blue-600 via-cyan-500 to-green-400',
  social_youtube: '',
  social_instagram: '',
  social_tiktok: '',
  social_twitch: '',
  social_spotify: '',
};

function generateId(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export default function AdminPanel() {
  const { isAdmin, isOwner, user } = useAuth();
  const { creators, addCreatorToStore, removeCreatorFromStore, updateCreatorInStore } = useStore();
  const [tab, setTab] = useState('add');        // 'add' | 'manage' | 'users'
  const [form, setForm] = useState({ ...emptyForm });
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);
  const [users, setUsers] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [categories, setCategories] = useState(CATEGORIES);
  const [customCategory, setCustomCategory] = useState('');
  const [assetTypes, setAssetTypes] = useState(ASSET_TYPES);
  const [customType, setCustomType] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [submissions, setSubmissions] = useState([]);
  const [loadingSubmissions, setLoadingSubmissions] = useState(false);
  const [submissionFilter, setSubmissionFilter] = useState('pending');

  // Redirect non-admins
  if (!isAdmin) return <Navigate to="/dashboard" replace />;

  const showMessage = (text, isError = false) => {
    setMessage({ text, isError });
    setTimeout(() => setMessage(null), 3000);
  };

  // ── Add / Edit Creator ──
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return showMessage('Name is required', true);

    setSaving(true);
    try {
      const id = editingId || generateId(form.name);
      const creatorData = {
        id,
        name: form.name.trim(),
        handle: form.handle.trim() || `@${id}`,
        asset_type: form.asset_type,
        category: form.category,
        description: form.description.trim(),
        base_price: parseFloat(form.base_price) || 10,
        avatar: form.avatar.trim() || `https://unavatar.io/instagram/${id}`,
        banner: form.banner.trim() || null,
        banner_gradient: form.banner_gradient,
        social_youtube: form.social_youtube.trim() || null,
        social_instagram: form.social_instagram.trim() || null,
        social_tiktok: form.social_tiktok.trim() || null,
        social_twitch: form.social_twitch.trim() || null,
        social_spotify: form.social_spotify.trim() || null,
        platforms: JSON.stringify({}),
        total_followers: 0,
        api_ids: JSON.stringify({}),
        created_by: user?.id || null,
      };

      if (editingId) {
        // Update existing
        const { id: _, created_by: __, ...updates } = creatorData;
        await updateCreator(editingId, updates);
        updateCreatorInStore(editingId, creatorData);
        showMessage(`Updated ${form.name}`);
      } else {
        // Add new
        await addCreator(creatorData);
        addCreatorToStore(creatorData);
        showMessage(`Added ${form.name}`);
      }

      setForm({ ...emptyForm });
      setEditingId(null);
    } catch (err) {
      showMessage(err.message, true);
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (creator) => {
    setForm({
      name: creator.name || '',
      handle: creator.handle || '',
      asset_type: creator.assetType || creator.asset_type || 'creator',
      category: creator.category || 'Entertainment',
      description: creator.description || '',
      base_price: String(creator.basePrice || creator.base_price || 10),
      avatar: creator.avatar || '',
      banner: creator.banner || '',
      banner_gradient: creator.bannerGradient || creator.banner_gradient || '',
      social_youtube: creator.social_youtube || creator.apiIds?.youtube ? `https://youtube.com/channel/${creator.apiIds?.youtube}` : '',
      social_instagram: creator.social_instagram || creator.apiIds?.instagram ? `https://instagram.com/${creator.apiIds?.instagram}` : '',
      social_tiktok: creator.social_tiktok || creator.apiIds?.tiktok ? `https://tiktok.com/@${creator.apiIds?.tiktok}` : '',
      social_twitch: creator.social_twitch || creator.apiIds?.twitch ? `https://twitch.tv/${creator.apiIds?.twitch}` : '',
      social_spotify: creator.social_spotify || '',
    });
    setEditingId(creator.id);
    setTab('add');
  };

  const handleDelete = async (creator) => {
    if (!window.confirm(`Delete ${creator.name}? This cannot be undone.`)) return;
    try {
      await deleteCreator(creator.id, creator.name);
      removeCreatorFromStore(creator.id);
      showMessage(`Deleted ${creator.name}`);
    } catch (err) {
      showMessage(err.message, true);
    }
  };

  // ── Users Management (Owner only) ──
  const loadUsers = async () => {
    setLoadingUsers(true);
    try {
      const data = await fetchAllUsers();
      setUsers(data);
    } catch (err) {
      showMessage(err.message, true);
    } finally {
      setLoadingUsers(false);
    }
  };

  // ── Submissions Management ──
  const loadSubmissions = async (status) => {
    setLoadingSubmissions(true);
    try {
      const data = await fetchSubmissions(status);
      setSubmissions(data);
    } catch (err) {
      showMessage(err.message, true);
    } finally {
      setLoadingSubmissions(false);
    }
  };

  const handleReviewSubmission = async (submission, decision) => {
    try {
      await reviewSubmission(submission.id, decision, user?.id);
      if (decision === 'approved') {
        // Auto-create the creator
        const creatorData = {
          id: submission.handle?.replace('@', '').toLowerCase().replace(/[^a-z0-9]+/g, '-') || submission.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
          name: submission.name,
          handle: submission.handle || `@${submission.name.replace(/\s+/g, '')}`,
          asset_type: submission.asset_type || 'creator',
          category: submission.category || 'Entertainment',
          description: submission.description || '',
          base_price: parseFloat(submission.base_price) || 10,
          avatar: submission.avatar || `https://unavatar.io/${submission.name.toLowerCase().replace(/\s+/g, '')}`,
          social_youtube: submission.social_youtube || null,
          social_instagram: submission.social_instagram || null,
          social_tiktok: submission.social_tiktok || null,
          social_twitch: submission.social_twitch || null,
          social_spotify: submission.social_spotify || null,
          platforms: '{}',
          total_followers: 0,
          api_ids: '{}',
          created_by: user?.id,
        };
        try {
          await addCreator(creatorData);
          addCreatorToStore(creatorData);
        } catch (e) {
          console.warn('Auto-create after approval failed:', e.message);
        }
      }
      showMessage(`Submission ${decision}`);
      loadSubmissions(submissionFilter);
    } catch (err) {
      showMessage(err.message, true);
    }
  };

  const handleRoleChange = async (targetId, newRole) => {
    try {
      await setUserRole(targetId, newRole);
      await insertLog('admin', `Changed role of user ${targetId} to ${newRole}`);
      setUsers(users.map(u => u.id === targetId ? { ...u, role: newRole } : u));
      showMessage(`Role updated to ${newRole}`);
    } catch (err) {
      showMessage(err.message, true);
    }
  };

  const tabs = [
    { id: 'add', label: editingId ? 'Edit Creator' : 'Add Creator', icon: 'person_add' },
    { id: 'manage', label: 'Manage', icon: 'tune' },
  ];
  if (isAdmin || isOwner) tabs.push({ id: 'applications', label: 'Applications', icon: 'assignment' });
  if (isOwner) tabs.push({ id: 'users', label: 'Users', icon: 'group' });

  return (
    <div className="pt-24 pb-32 px-4 md:px-10 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <span className="material-symbols-outlined text-3xl text-primary" style={{ fontVariationSettings: "'FILL' 1" }}>admin_panel_settings</span>
        <h1 className="font-headline font-black text-2xl md:text-3xl tracking-tight">Admin Panel</h1>
        {isOwner && <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 text-xs font-bold uppercase tracking-wider">Owner</span>}
      </div>

      {/* Message */}
      {message && (
        <div className={`mb-4 p-3 rounded-lg text-sm font-bold ${message.isError ? 'bg-red-500/20 text-red-400' : 'bg-green-500/20 text-green-400'}`}>
          {message.text}
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-2 mb-6 overflow-x-auto">
        {tabs.map(t => (
          <button
            key={t.id}
            onClick={() => {
              setTab(t.id);
              if (t.id === 'users') loadUsers();
              if (t.id === 'applications') loadSubmissions(submissionFilter);
              if (t.id === 'add' && !editingId) setForm({ ...emptyForm });
            }}
            className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm font-bold whitespace-nowrap transition-all ${
              tab === t.id ? 'bg-primary text-black' : 'bg-surface-container-high text-on-surface-variant hover:bg-surface-container-highest'
            }`}
          >
            <span className="material-symbols-outlined text-sm">{t.icon}</span>
            {t.label}
          </button>
        ))}
      </div>

      {/* ══════════ ADD / EDIT CREATOR TAB ══════════ */}
      {tab === 'add' && (
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Basic Info */}
          <div className="bg-surface-container rounded-2xl p-6 border border-outline-variant/10">
            <h2 className="font-headline font-bold text-lg mb-4">Basic Information</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase text-on-surface-variant tracking-wider mb-1">Name *</label>
                <input type="text" value={form.name} onChange={e => setForm({...form, name: e.target.value})}
                  className="w-full bg-surface-container-high border border-outline-variant/20 rounded-lg px-4 py-3 text-sm focus:border-primary focus:outline-none"
                  placeholder="MrBeast" />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-on-surface-variant tracking-wider mb-1">Username</label>
                <input type="text" value={form.handle} onChange={e => setForm({...form, handle: e.target.value})}
                  className="w-full bg-surface-container-high border border-outline-variant/20 rounded-lg px-4 py-3 text-sm focus:border-primary focus:outline-none"
                  placeholder="@MrBeast" />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-on-surface-variant tracking-wider mb-1">Type *</label>
                <select value={form.asset_type} onChange={e => setForm({...form, asset_type: e.target.value})}
                  className="w-full bg-surface-container-high border border-outline-variant/20 rounded-lg px-4 py-3 text-sm focus:border-primary focus:outline-none">
                  {assetTypes.map(t => <option key={t} value={t}>{t.charAt(0).toUpperCase() + t.slice(1)}</option>)}
                  <option value="__custom_type__">+ Add New Type</option>
                </select>
                {form.asset_type === '__custom_type__' && (
                  <div className="flex gap-2 mt-2">
                    <input
                      type="text"
                      value={customType}
                      onChange={e => setCustomType(e.target.value)}
                      className="flex-1 bg-surface-container-high border border-outline-variant/20 rounded-lg px-4 py-2 text-sm focus:border-primary focus:outline-none"
                      placeholder="New type name..."
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const trimmed = customType.trim().toLowerCase();
                        if (trimmed && !assetTypes.includes(trimmed)) {
                          setAssetTypes(prev => [...prev, trimmed]);
                          setForm({...form, asset_type: trimmed});
                          setCustomType('');
                        } else if (assetTypes.includes(trimmed)) {
                          setForm({...form, asset_type: trimmed});
                          setCustomType('');
                        }
                      }}
                      className="px-4 py-2 rounded-lg bg-primary text-black font-bold text-sm hover:brightness-110 transition-all"
                    >
                      Add
                    </button>
                  </div>
                )}
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-on-surface-variant tracking-wider mb-1">Category</label>
                <select value={form.category} onChange={e => setForm({...form, category: e.target.value})}
                  className="w-full bg-surface-container-high border border-outline-variant/20 rounded-lg px-4 py-3 text-sm focus:border-primary focus:outline-none">
                  {categories.map(c => <option key={c} value={c}>{c}</option>)}
                  <option value="__custom__">+ Add New Category</option>
                </select>
                {form.category === '__custom__' && (
                  <div className="flex gap-2 mt-2">
                    <input
                      type="text"
                      value={customCategory}
                      onChange={e => setCustomCategory(e.target.value)}
                      className="flex-1 bg-surface-container-high border border-outline-variant/20 rounded-lg px-4 py-2 text-sm focus:border-primary focus:outline-none"
                      placeholder="New category name..."
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const trimmed = customCategory.trim();
                        if (trimmed && !categories.includes(trimmed)) {
                          setCategories(prev => [...prev, trimmed]);
                          setForm({...form, category: trimmed});
                          setCustomCategory('');
                        } else if (categories.includes(trimmed)) {
                          setForm({...form, category: trimmed});
                          setCustomCategory('');
                        }
                      }}
                      className="px-4 py-2 rounded-lg bg-primary text-black font-bold text-sm hover:brightness-110 transition-all"
                    >
                      Add
                    </button>
                  </div>
                )}
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-on-surface-variant tracking-wider mb-1">Base Price</label>
                <input type="number" step="0.01" value={form.base_price} onChange={e => setForm({...form, base_price: e.target.value})}
                  className="w-full bg-surface-container-high border border-outline-variant/20 rounded-lg px-4 py-3 text-sm focus:border-primary focus:outline-none"
                  placeholder="10.00" />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-on-surface-variant tracking-wider mb-1">Profile Image URL</label>
                <input type="text" value={form.avatar} onChange={e => setForm({...form, avatar: e.target.value})}
                  className="w-full bg-surface-container-high border border-outline-variant/20 rounded-lg px-4 py-3 text-sm focus:border-primary focus:outline-none"
                  placeholder="https://..." />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-on-surface-variant tracking-wider mb-1">Banner Image URL</label>
                <input type="text" value={form.banner} onChange={e => setForm({...form, banner: e.target.value})}
                  className="w-full bg-surface-container-high border border-outline-variant/20 rounded-lg px-4 py-3 text-sm focus:border-primary focus:outline-none"
                  placeholder="https://... (leave empty for gradient)" />
              </div>
            </div>
            <div className="mt-4">
              <label className="block text-xs font-bold uppercase text-on-surface-variant tracking-wider mb-1">Description</label>
              <textarea value={form.description} onChange={e => setForm({...form, description: e.target.value})}
                className="w-full bg-surface-container-high border border-outline-variant/20 rounded-lg px-4 py-3 text-sm focus:border-primary focus:outline-none h-20 resize-none"
                placeholder="Short bio..." />
            </div>
          </div>

          {/* Social Links */}
          <div className="bg-surface-container rounded-2xl p-6 border border-outline-variant/10">
            <h2 className="font-headline font-bold text-lg mb-4">Social Links</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                { key: 'social_youtube', label: 'YouTube URL', icon: 'smart_display', color: 'text-red-500', placeholder: 'https://youtube.com/@...' },
                { key: 'social_instagram', label: 'Instagram URL', icon: 'photo_camera', color: 'text-pink-500', placeholder: 'https://instagram.com/...' },
                { key: 'social_tiktok', label: 'TikTok URL', icon: 'music_note', color: 'text-cyan-400', placeholder: 'https://tiktok.com/@...' },
                { key: 'social_twitch', label: 'Twitch URL', icon: 'videogame_asset', color: 'text-purple-500', placeholder: 'https://twitch.tv/...' },
                { key: 'social_spotify', label: 'Spotify URL', icon: 'headphones', color: 'text-green-500', placeholder: 'https://open.spotify.com/artist/...' },
              ].map(s => (
                <div key={s.key} className="flex items-center gap-2">
                  <span className={`material-symbols-outlined ${s.color}`}>{s.icon}</span>
                  <input type="text" value={form[s.key]} onChange={e => setForm({...form, [s.key]: e.target.value})}
                    className="flex-1 bg-surface-container-high border border-outline-variant/20 rounded-lg px-4 py-3 text-sm focus:border-primary focus:outline-none"
                    placeholder={s.placeholder} />
                </div>
              ))}
            </div>
          </div>

          {/* Submit */}
          <div className="flex gap-3">
            <button type="submit" disabled={saving}
              className="px-8 py-3 rounded-full bg-primary text-black font-headline font-bold text-sm hover:brightness-110 transition-all disabled:opacity-50">
              {saving ? 'Saving...' : editingId ? 'Update Creator' : 'Add Creator'}
            </button>
            {editingId && (
              <button type="button" onClick={() => { setEditingId(null); setForm({ ...emptyForm }); }}
                className="px-6 py-3 rounded-full bg-surface-container-high text-on-surface-variant font-bold text-sm hover:bg-surface-container-highest">
                Cancel Edit
              </button>
            )}
          </div>
        </form>
      )}

      {/* ══════════ MANAGE CREATORS TAB ══════════ */}
      {tab === 'manage' && (() => {
        const filteredCreators = creators.filter(c =>
          c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          c.handle?.toLowerCase().includes(searchQuery.toLowerCase()) ||
          c.category?.toLowerCase().includes(searchQuery.toLowerCase())
        );
        return (
        <div className="space-y-3">
          <div className="relative">
            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-lg">search</span>
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search creators..."
              className="w-full bg-surface-container-high border border-outline-variant/20 rounded-xl pl-10 pr-4 py-3 text-sm focus:border-primary focus:outline-none mb-4"
            />
          </div>
          <p className="text-on-surface-variant text-xs font-bold mb-2">{filteredCreators.length} of {creators.length} creators</p>
          {creators.length === 0 && <p className="text-on-surface-variant text-center py-8">No creators yet.</p>}
          {creators.length > 0 && filteredCreators.length === 0 && <p className="text-on-surface-variant text-center py-8">No creators match your search.</p>}
          {filteredCreators.map(c => (
            <div key={c.id} className="flex items-center gap-4 bg-surface-container rounded-2xl p-4 border border-outline-variant/10">
              <img src={c.avatar} alt={c.name} className="w-12 h-12 rounded-full object-cover bg-surface-container-high"
                onError={e => { e.target.style.display = 'none'; }} />
              <div className="flex-1 min-w-0">
                <p className="font-headline font-bold text-sm truncate">{c.name}</p>
                <p className="text-on-surface-variant text-xs truncate">{c.handle} &middot; {c.assetType || c.asset_type || 'creator'} &middot; {c.category}</p>
              </div>
              <div className="flex gap-2 shrink-0">
                <button onClick={() => handleEdit(c)}
                  className="w-9 h-9 rounded-full bg-surface-container-high flex items-center justify-center hover:bg-primary/20 transition-colors">
                  <span className="material-symbols-outlined text-sm text-primary">edit</span>
                </button>
                <button onClick={() => handleDelete(c)}
                  className="w-9 h-9 rounded-full bg-surface-container-high flex items-center justify-center hover:bg-red-500/20 transition-colors">
                  <span className="material-symbols-outlined text-sm text-red-400">delete</span>
                </button>
              </div>
            </div>
          ))}
        </div>
        );
      })()}

      {/* ══════════ APPLICATIONS TAB ══════════ */}
      {tab === 'applications' && (
        <div className="space-y-4">
          {/* Filter buttons */}
          <div className="flex gap-2 mb-4">
            {['pending', 'approved', 'denied'].map(s => (
              <button
                key={s}
                onClick={() => { setSubmissionFilter(s); loadSubmissions(s); }}
                className={`px-4 py-2 rounded-full text-xs font-bold capitalize transition-all ${
                  submissionFilter === s
                    ? s === 'pending' ? 'bg-amber-500 text-black' : s === 'approved' ? 'bg-green-500 text-black' : 'bg-red-500 text-black'
                    : 'bg-surface-container-high text-on-surface-variant hover:bg-surface-container-highest'
                }`}
              >
                {s}
              </button>
            ))}
          </div>

          {loadingSubmissions ? (
            <p className="text-on-surface-variant text-center py-8">Loading submissions...</p>
          ) : submissions.length === 0 ? (
            <div className="text-center py-12">
              <span className="material-symbols-outlined text-5xl text-on-surface-variant mb-2 block">inbox</span>
              <p className="text-on-surface-variant">No {submissionFilter} submissions</p>
            </div>
          ) : (
            submissions.map(s => (
              <div key={s.id} className="bg-surface-container rounded-2xl p-5 border border-outline-variant/10">
                <div className="flex items-start gap-4">
                  {s.avatar ? (
                    <img src={s.avatar} alt={s.name} className="w-12 h-12 rounded-full object-cover bg-surface-container-high" onError={e => { e.target.style.display = 'none' }} />
                  ) : (
                    <div className="w-12 h-12 rounded-full bg-surface-container-high flex items-center justify-center font-headline font-bold text-lg">
                      {(s.name || '?')[0].toUpperCase()}
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <h3 className="font-headline font-bold text-sm">{s.name}</h3>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-surface-container-high text-on-surface-variant">
                        {s.asset_type || 'creator'}
                      </span>
                      <span className="text-on-surface-variant text-xs">{s.category}</span>
                    </div>
                    {s.handle && <p className="text-on-surface-variant text-xs mb-1">{s.handle}</p>}
                    {s.description && <p className="text-on-surface-variant text-sm mb-2">{s.description}</p>}
                    {s.reason && (
                      <div className="bg-surface-container-high rounded-lg p-3 mb-2">
                        <p className="text-[10px] font-bold uppercase text-on-surface-variant tracking-wider mb-1">Reason for submission</p>
                        <p className="text-sm">{s.reason}</p>
                      </div>
                    )}
                    {/* Social links */}
                    <div className="flex gap-2 flex-wrap mb-3">
                      {s.social_youtube && <span className="text-[10px] bg-red-500/20 text-red-400 px-2 py-0.5 rounded-full font-bold">YouTube</span>}
                      {s.social_instagram && <span className="text-[10px] bg-pink-500/20 text-pink-400 px-2 py-0.5 rounded-full font-bold">Instagram</span>}
                      {s.social_tiktok && <span className="text-[10px] bg-cyan-500/20 text-cyan-400 px-2 py-0.5 rounded-full font-bold">TikTok</span>}
                      {s.social_twitch && <span className="text-[10px] bg-purple-500/20 text-purple-400 px-2 py-0.5 rounded-full font-bold">Twitch</span>}
                      {s.social_spotify && <span className="text-[10px] bg-green-500/20 text-green-400 px-2 py-0.5 rounded-full font-bold">Spotify</span>}
                    </div>
                    <p className="text-on-surface-variant text-[10px]">
                      Submitted {new Date(s.created_at).toLocaleDateString()} by {s.submitted_by?.substring(0, 8)}...
                    </p>
                  </div>
                </div>
                {/* Action buttons — only for pending submissions */}
                {s.status === 'pending' && (
                  <div className="flex gap-3 mt-4 pt-4 border-t border-outline-variant/10">
                    <button
                      onClick={() => handleReviewSubmission(s, 'approved')}
                      className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-green-500/20 text-green-400 font-bold text-sm hover:bg-green-500/30 transition-colors"
                    >
                      <span className="material-symbols-outlined text-sm">check_circle</span>
                      Approve
                    </button>
                    <button
                      onClick={() => handleReviewSubmission(s, 'denied')}
                      className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-red-500/20 text-red-400 font-bold text-sm hover:bg-red-500/30 transition-colors"
                    >
                      <span className="material-symbols-outlined text-sm">cancel</span>
                      Deny
                    </button>
                  </div>
                )}
                {/* Status badge for reviewed */}
                {s.status !== 'pending' && (
                  <div className="mt-3 pt-3 border-t border-outline-variant/10 flex items-center gap-2">
                    <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase ${
                      s.status === 'approved' ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'
                    }`}>{s.status}</span>
                    {s.reviewed_at && <span className="text-on-surface-variant text-xs">on {new Date(s.reviewed_at).toLocaleDateString()}</span>}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* ══════════ USERS TAB (Owner only) ══════════ */}
      {tab === 'users' && isOwner && (
        <div className="space-y-3">
          {loadingUsers && <p className="text-on-surface-variant text-center py-8">Loading users...</p>}
          {!loadingUsers && users.length === 0 && <p className="text-on-surface-variant text-center py-8">No users found.</p>}
          {users.map(u => (
            <div key={u.id} className="flex items-center gap-4 bg-surface-container rounded-2xl p-4 border border-outline-variant/10">
              <div className="w-10 h-10 rounded-full bg-surface-container-high flex items-center justify-center font-headline font-bold text-sm">
                {(u.username || 'U')[0].toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-headline font-bold text-sm truncate">{u.username || 'Unknown'}</p>
                <p className="text-on-surface-variant text-xs truncate">{u.email || u.id}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                  u.role === 'owner' ? 'bg-amber-500/20 text-amber-400' :
                  u.role === 'admin' ? 'bg-primary/20 text-primary' :
                  'bg-surface-container-high text-on-surface-variant'
                }`}>{u.role}</span>
                {u.role !== 'owner' && (
                  <select
                    value={u.role}
                    onChange={e => handleRoleChange(u.id, e.target.value)}
                    className="bg-surface-container-high border border-outline-variant/20 rounded-lg px-2 py-1 text-xs focus:outline-none"
                  >
                    <option value="user">User</option>
                    <option value="admin">Admin</option>
                  </select>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
