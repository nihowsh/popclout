import { useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { submitCreatorApplication } from '../services/database';
import { Link } from 'react-router-dom';

const ASSET_TYPES = ['creator', 'artist', 'actor', 'athlete'];
const CATEGORIES = ['Entertainment', 'Comedy', 'Comedy/Roast', 'Gaming', 'Gaming/Streaming', 'Gaming/Entertainment', 'Music', 'Bollywood', 'Hollywood', 'Cricket', 'Football', 'Basketball'];

export default function SubmitCreator() {
  const { user } = useAuth();
  const [form, setForm] = useState({
    name: '',
    handle: '',
    asset_type: 'creator',
    category: 'Entertainment',
    description: '',
    base_price: '10',
    avatar: '',
    social_youtube: '',
    social_instagram: '',
    social_tiktok: '',
    social_twitch: '',
    social_spotify: '',
    reason: '',
  });
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) { setError('Creator name is required'); return; }
    if (!form.reason.trim()) { setError('Please explain why this creator should be listed'); return; }

    setSaving(true);
    setError(null);
    try {
      await submitCreatorApplication({
        submitted_by: user.id,
        name: form.name.trim(),
        handle: form.handle.trim() || `@${form.name.trim().replace(/\s+/g, '')}`,
        asset_type: form.asset_type,
        category: form.category,
        description: form.description.trim(),
        base_price: parseFloat(form.base_price) || 10,
        avatar: form.avatar.trim() || null,
        social_youtube: form.social_youtube.trim() || null,
        social_instagram: form.social_instagram.trim() || null,
        social_tiktok: form.social_tiktok.trim() || null,
        social_twitch: form.social_twitch.trim() || null,
        social_spotify: form.social_spotify.trim() || null,
        reason: form.reason.trim(),
      });
      setSubmitted(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (submitted) {
    return (
      <div className="pt-24 pb-32 px-4 md:px-10 max-w-2xl mx-auto text-center">
        <div className="bg-surface-container rounded-2xl p-10 border border-outline-variant/10">
          <span className="material-symbols-outlined text-6xl text-tertiary-fixed mb-4 block" style={{ fontVariationSettings: "'FILL' 1" }}>check_circle</span>
          <h1 className="font-headline font-black text-3xl mb-3">Submitted!</h1>
          <p className="text-on-surface-variant mb-6">
            Your application for <strong>{form.name}</strong> has been sent to our team. You'll be notified when it's reviewed.
          </p>
          <div className="flex gap-3 justify-center">
            <button
              onClick={() => { setSubmitted(false); setForm({ name: '', handle: '', asset_type: 'creator', category: 'Entertainment', description: '', base_price: '10', avatar: '', social_youtube: '', social_instagram: '', social_tiktok: '', social_twitch: '', social_spotify: '', reason: '' }); }}
              className="px-6 py-3 bg-surface-container-high rounded-full font-bold text-sm hover:bg-surface-container-highest transition-colors"
            >
              Submit Another
            </button>
            <Link to="/explore" className="px-6 py-3 bg-primary text-black rounded-full font-bold text-sm">
              Back to Explore
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="pt-24 pb-32 px-4 md:px-10 max-w-3xl mx-auto">
      {/* Header */}
      <div className="flex items-center gap-3 mb-2">
        <span className="material-symbols-outlined text-3xl text-tertiary-fixed" style={{ fontVariationSettings: "'FILL' 1" }}>person_add</span>
        <h1 className="font-headline font-black text-2xl md:text-3xl tracking-tight">Submit a Creator</h1>
      </div>
      <p className="text-on-surface-variant mb-6">
        Know someone who deserves to be on Popclout? Submit their profile and our team will review it. You can also nominate yourself!
      </p>

      {error && (
        <div className="mb-4 p-3 rounded-lg text-sm font-bold bg-red-500/20 text-red-400">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Basic Info */}
        <div className="bg-surface-container rounded-2xl p-6 border border-outline-variant/10">
          <h2 className="font-headline font-bold text-lg mb-4">Basic Information</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase text-on-surface-variant tracking-wider mb-1">Creator Name *</label>
              <input type="text" value={form.name} onChange={e => setForm({...form, name: e.target.value})}
                className="w-full bg-surface-container-high border border-outline-variant/20 rounded-lg px-4 py-3 text-sm focus:border-primary focus:outline-none"
                placeholder="e.g. MrBeast" />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-on-surface-variant tracking-wider mb-1">Username / Handle</label>
              <input type="text" value={form.handle} onChange={e => setForm({...form, handle: e.target.value})}
                className="w-full bg-surface-container-high border border-outline-variant/20 rounded-lg px-4 py-3 text-sm focus:border-primary focus:outline-none"
                placeholder="@MrBeast" />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-on-surface-variant tracking-wider mb-1">Type</label>
              <select value={form.asset_type} onChange={e => setForm({...form, asset_type: e.target.value})}
                className="w-full bg-surface-container-high border border-outline-variant/20 rounded-lg px-4 py-3 text-sm focus:border-primary focus:outline-none">
                {ASSET_TYPES.map(t => <option key={t} value={t}>{t.charAt(0).toUpperCase() + t.slice(1)}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-on-surface-variant tracking-wider mb-1">Category</label>
              <select value={form.category} onChange={e => setForm({...form, category: e.target.value})}
                className="w-full bg-surface-container-high border border-outline-variant/20 rounded-lg px-4 py-3 text-sm focus:border-primary focus:outline-none">
                {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-on-surface-variant tracking-wider mb-1">Profile Image URL</label>
              <input type="text" value={form.avatar} onChange={e => setForm({...form, avatar: e.target.value})}
                className="w-full bg-surface-container-high border border-outline-variant/20 rounded-lg px-4 py-3 text-sm focus:border-primary focus:outline-none"
                placeholder="https://..." />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-on-surface-variant tracking-wider mb-1">Suggested Price</label>
              <input type="number" step="0.01" min="10" value={form.base_price} onChange={e => setForm({...form, base_price: e.target.value})}
                className="w-full bg-surface-container-high border border-outline-variant/20 rounded-lg px-4 py-3 text-sm focus:border-primary focus:outline-none"
                placeholder="10.00" />
            </div>
          </div>
          <div className="mt-4">
            <label className="block text-xs font-bold uppercase text-on-surface-variant tracking-wider mb-1">Description</label>
            <textarea value={form.description} onChange={e => setForm({...form, description: e.target.value})}
              className="w-full bg-surface-container-high border border-outline-variant/20 rounded-lg px-4 py-3 text-sm focus:border-primary focus:outline-none h-20 resize-none"
              placeholder="Short bio about the creator..." />
          </div>
        </div>

        {/* Social Links */}
        <div className="bg-surface-container rounded-2xl p-6 border border-outline-variant/10">
          <h2 className="font-headline font-bold text-lg mb-4">Social Links</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              { key: 'social_youtube', label: 'YouTube', icon: 'smart_display', color: 'text-red-500', placeholder: 'https://youtube.com/@...' },
              { key: 'social_instagram', label: 'Instagram', icon: 'photo_camera', color: 'text-pink-500', placeholder: 'https://instagram.com/...' },
              { key: 'social_tiktok', label: 'TikTok', icon: 'music_note', color: 'text-cyan-400', placeholder: 'https://tiktok.com/@...' },
              { key: 'social_twitch', label: 'Twitch', icon: 'videogame_asset', color: 'text-purple-500', placeholder: 'https://twitch.tv/...' },
              { key: 'social_spotify', label: 'Spotify', icon: 'headphones', color: 'text-green-500', placeholder: 'https://open.spotify.com/artist/...' },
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

        {/* Reason */}
        <div className="bg-surface-container rounded-2xl p-6 border border-outline-variant/10">
          <h2 className="font-headline font-bold text-lg mb-4">Why should they be listed? *</h2>
          <textarea value={form.reason} onChange={e => setForm({...form, reason: e.target.value})}
            className="w-full bg-surface-container-high border border-outline-variant/20 rounded-lg px-4 py-3 text-sm focus:border-primary focus:outline-none h-28 resize-none"
            placeholder="Explain why this creator/artist/athlete should be on Popclout. What makes them popular? How big is their following?" />
        </div>

        {/* Submit */}
        <button type="submit" disabled={saving}
          className="w-full px-8 py-4 rounded-full bg-gradient-to-r from-primary to-secondary text-black font-headline font-bold text-sm hover:brightness-110 transition-all disabled:opacity-50">
          {saving ? 'Submitting...' : 'Submit for Review'}
        </button>
      </form>
    </div>
  );
}
