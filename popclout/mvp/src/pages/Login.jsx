import { useState } from 'react';
import { useAuth } from '../hooks/useAuth.jsx';
import { useSearchParams, Link } from 'react-router-dom';

const TABS = { LOGIN: 'login', SIGNUP: 'signup' };

export default function Login() {
  const { login, signup } = useAuth();
  const [searchParams] = useSearchParams();
  const startSignup = searchParams.get('signup') === '1';
  const [activeTab, setActiveTab] = useState(startSignup ? TABS.SIGNUP : TABS.LOGIN);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  function resetForm() {
    setUsername('');
    setEmail('');
    setPassword('');
    setError('');
  }

  function switchTab(tab) {
    setActiveTab(tab);
    resetForm();
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      if (activeTab === TABS.SIGNUP) {
        if (!username.trim()) throw new Error('Username is required.');
        if (username.trim().length < 3) throw new Error('Username must be at least 3 characters.');
        if (!email.trim()) throw new Error('Email is required.');
        if (!password) throw new Error('Password is required.');
        if (password.length < 6) throw new Error('Password must be at least 6 characters.');

        await signup(username.trim(), email.trim(), password);
      } else {
        if (!email.trim()) throw new Error('Email is required.');
        if (!password) throw new Error('Password is required.');
        await login(email.trim(), password);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  const isSignup = activeTab === TABS.SIGNUP;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-surface overflow-hidden">
      {/* Floating blur blobs */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-32 -left-32 h-[420px] w-[420px] rounded-full bg-primary/20 blur-[120px]" />
        <div className="absolute -right-24 top-1/3 h-[360px] w-[360px] rounded-full bg-secondary/20 blur-[120px]" />
        <div className="absolute bottom-[-80px] left-1/3 h-[300px] w-[300px] rounded-full bg-primary/10 blur-[100px]" />
      </div>

      {/* Card */}
      <div className="relative z-10 w-full max-w-md mx-4">
        {/* Logo + tagline */}
        <div className="mb-8 text-center">
          <h1
            className="font-headline text-4xl font-bold italic tracking-tight text-primary"
            style={{ fontFamily: 'Epilogue, sans-serif' }}
          >
            POPCLOUT
          </h1>
          <p className="mt-2 text-sm text-on-surface-variant" style={{ fontFamily: 'Inter, sans-serif' }}>
            The world's first liquid attention market
          </p>
        </div>

        {/* Glass card */}
        <div className="rounded-2xl border border-white/[0.06] bg-surface-container/60 p-8 shadow-2xl backdrop-blur-xl">
          {/* Tab toggle */}
          <div className="mb-6 flex rounded-xl bg-surface-container-low p-1">
            <button
              type="button"
              onClick={() => switchTab(TABS.LOGIN)}
              className={`flex-1 rounded-lg py-2.5 text-sm font-semibold transition-all duration-200 ${
                activeTab === TABS.LOGIN
                  ? 'bg-gradient-to-r from-primary to-secondary text-white shadow-md'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Login
            </button>
            <button
              type="button"
              onClick={() => switchTab(TABS.SIGNUP)}
              className={`flex-1 rounded-lg py-2.5 text-sm font-semibold transition-all duration-200 ${
                activeTab === TABS.SIGNUP
                  ? 'bg-gradient-to-r from-primary to-secondary text-white shadow-md'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Sign Up
            </button>
          </div>

          {/* Error */}
          {error && (
            <div className="mb-4 rounded-lg bg-error/10 px-4 py-3 text-sm text-error">
              {error}
              {error.toLowerCase().includes('database error') && (
                <div className="mt-2 pt-2 border-t border-error/20 text-xs">
                  <p className="font-bold mb-1">⚡ Quick Fix Required (one-time):</p>
                  <p>Open your <a href="https://supabase.com/dashboard/project/ljyyoehpikkmlexgujih/sql" target="_blank" rel="noopener" className="underline font-bold hover:text-error/80">Supabase SQL Editor</a>, paste the contents of <code className="bg-error/20 px-1 rounded">supabase/FIX_SIGNUP.sql</code>, and click Run.</p>
                </div>
              )}
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            {isSignup && (
              <div>
                <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-on-surface-variant">
                  Username
                </label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Choose a username"
                  autoComplete="username"
                  className="w-full rounded-xl border border-white/[0.06] bg-surface-container-low px-4 py-3 text-sm text-on-surface placeholder-on-surface-variant/50 outline-none transition-colors focus:border-primary/50 focus:ring-1 focus:ring-primary/30"
                />
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-on-surface-variant">
                Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                className="w-full rounded-xl border border-white/[0.06] bg-surface-container-low px-4 py-3 text-sm text-on-surface placeholder-on-surface-variant/50 outline-none transition-colors focus:border-primary/50 focus:ring-1 focus:ring-primary/30"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-on-surface-variant">
                Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isSignup ? 'Min. 6 characters' : 'Enter your password'}
                autoComplete={isSignup ? 'new-password' : 'current-password'}
                className="w-full rounded-xl border border-white/[0.06] bg-surface-container-low px-4 py-3 text-sm text-on-surface placeholder-on-surface-variant/50 outline-none transition-colors focus:border-primary/50 focus:ring-1 focus:ring-primary/30"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-2 w-full rounded-xl bg-gradient-to-r from-primary to-secondary py-3.5 text-sm font-bold text-white shadow-lg shadow-primary/20 transition-all duration-150 hover:shadow-xl hover:shadow-primary/30 active:scale-[0.95] disabled:opacity-50 disabled:active:scale-100"
            >
              {loading
                ? 'Please wait...'
                : isSignup
                  ? 'Create Account'
                  : 'Sign In'}
            </button>
          </form>

          {/* Footer hint */}
          <p className="mt-6 text-center text-xs text-on-surface-variant/60">
            {isSignup
              ? 'Already have an account? '
              : "Don't have an account? "}
            <button
              type="button"
              onClick={() => switchTab(isSignup ? TABS.LOGIN : TABS.SIGNUP)}
              className="font-medium text-primary hover:underline"
            >
              {isSignup ? 'Sign in' : 'Sign up'}
            </button>
          </p>
        </div>

        {/* Bottom branding */}
        <div className="mt-6 text-center">
          <Link to="/" className="text-xs text-on-surface-variant/40 hover:text-primary transition-colors">
            &larr; Back to home
          </Link>
        </div>
      </div>
    </div>
  );
}
