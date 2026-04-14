import { useState } from 'react';
import { useAuth } from '../hooks/useAuth.jsx';
import { useSearchParams, Link } from 'react-router-dom';

function ReplitIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M4 4h6v6H4V4z" fill="#F26207"/>
      <path d="M10 4h6v6h-6V4z" fill="#F26207" opacity="0.7"/>
      <path d="M4 10h6v6H4v-6z" fill="#F26207" opacity="0.7"/>
      <path d="M10 10h6v6h-6v-6z" fill="#F26207"/>
      <path d="M10 16h6v4h-6v-4z" fill="#F26207" opacity="0.5"/>
    </svg>
  );
}

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.18 1.48-4.97 2.36-8.16 2.36-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
    </svg>
  );
}

const TABS = { LOGIN: 'login', SIGNUP: 'signup' };

export default function Login() {
  const { login, signup } = useAuth();
  const [searchParams] = useSearchParams();
  const startSignup = searchParams.get('signup') === '1';
  const [activeTab, setActiveTab] = useState(startSignup ? TABS.SIGNUP : TABS.LOGIN);
  const urlError = searchParams.get('error');
  const [error, setError] = useState(urlError || '');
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

          {/* Divider */}
          <div className="mt-4 flex items-center gap-3">
            <div className="flex-1 h-px bg-white/[0.06]" />
            <span className="text-xs text-on-surface-variant/40 font-medium">or</span>
            <div className="flex-1 h-px bg-white/[0.06]" />
          </div>

          {/* Replit sign-in */}
          <a
            href="/api/auth/replit"
            className="mt-4 flex w-full items-center justify-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.04] py-3 text-sm font-semibold text-on-surface transition-all hover:bg-white/[0.08] hover:border-white/[0.15] active:scale-[0.98]"
          >
            <ReplitIcon />
            Continue with Replit
          </a>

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
