import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { fetchProfile } from '../services/database';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);          // { id, username, email }
  const [profile, setProfile] = useState(null);     // { balance, username, role, ... }
  const [loading, setLoading] = useState(true);

  // Load profile data from Supabase
  const loadProfile = useCallback(async (userId) => {
    try {
      const p = await fetchProfile(userId);
      if (p) {
        setProfile(p);
        return p;
      }
    } catch (err) {
      console.warn('[Auth] Failed to load profile:', err.message);
    }
    return null;
  }, []);

  // Listen for auth state changes (login, logout, token refresh)
  useEffect(() => {
    let mounted = true;

    // If Supabase is not configured, skip auth entirely
    if (!supabase) {
      console.warn('[Auth] Supabase not configured — running in guest mode.');
      setLoading(false);
      return;
    }

    // Safety timeout — never stay in loading state for more than 5 seconds
    const safetyTimer = setTimeout(() => {
      if (mounted && loading) {
        console.warn('[Auth] Safety timeout — forcing loading=false');
        setLoading(false);
      }
    }, 5000);

    // Get initial session
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!mounted) return;
      if (session?.user) {
        const u = session.user;
        const sessionUser = {
          id: u.id,
          username: u.user_metadata?.username || u.email?.split('@')[0] || 'user',
          email: u.email,
        };
        setUser(sessionUser);
        try {
          await loadProfile(u.id);
        } catch (err) {
          console.warn('[Auth] Profile load failed during init:', err.message);
        }
      }
      if (mounted) setLoading(false);
    }).catch((err) => {
      console.error('[Auth] getSession failed:', err.message);
      if (mounted) setLoading(false);
    });

    // Subscribe to auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        if (!mounted) return;
        if (event === 'SIGNED_IN' && session?.user) {
          const u = session.user;
          const sessionUser = {
            id: u.id,
            username: u.user_metadata?.username || u.email?.split('@')[0] || 'user',
            email: u.email,
          };
          setUser(sessionUser);
          try {
            await loadProfile(u.id);
          } catch (err) {
            console.warn('[Auth] Profile load failed:', err.message);
          }
        } else if (event === 'SIGNED_OUT') {
          setUser(null);
          setProfile(null);
        }
      }
    );

    return () => {
      mounted = false;
      clearTimeout(safetyTimer);
      subscription.unsubscribe();
    };
  }, [loadProfile]);

  // ── Signup ──
  const signup = useCallback(async (username, email, password) => {
    const trimmedEmail = email.toLowerCase().trim();
    const trimmedUsername = username.trim();

    // Try server-side signup first (uses Auth Admin API + creates profile)
    try {
      const res = await fetch('/api/admin/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmedEmail, password, username: trimmedUsername }),
      });
      const result = await res.json();

      if (result.success) {
        // Server created the user — now sign in
        if (!supabase) throw new Error('Supabase is not configured.');
        const { data: loginData, error: loginError } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });
        if (loginError) throw new Error(loginError.message);

        const u = loginData.user;
        const sessionUser = { id: u.id, username: trimmedUsername, email: u.email };
        setUser(sessionUser);
        await loadProfile(u.id);
        return sessionUser;
      }
    } catch (proxyErr) {
      console.warn('[Auth] Server signup failed, trying client-side:', proxyErr.message);
    }

    // Fallback: client-side signup
    if (!supabase) throw new Error('Supabase is not configured. Please add your credentials.');
    const { data, error } = await supabase.auth.signUp({
      email: trimmedEmail,
      password,
      options: { data: { username: trimmedUsername } },
    });

    if (error) throw new Error(error.message);

    if (data.user) {
      const sessionUser = { id: data.user.id, username: trimmedUsername, email: data.user.email };
      setUser(sessionUser);

      // Ensure profile exists via proxy
      try {
        await fetch('/api/admin/create-profile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: data.user.id, username: trimmedUsername, email: trimmedEmail }),
        });
      } catch {}

      setTimeout(() => loadProfile(data.user.id), 500);
      return sessionUser;
    }
  }, [loadProfile]);

  // ── Login ──
  const login = useCallback(async (email, password) => {
    if (!supabase) throw new Error('Supabase is not configured. Please add your credentials.');
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.toLowerCase().trim(),
      password,
    });

    if (error) throw new Error(error.message);

    const u = data.user;
    const sessionUser = {
      id: u.id,
      username: u.user_metadata?.username || u.email?.split('@')[0] || 'user',
      email: u.email,
    };
    setUser(sessionUser);
    await loadProfile(u.id);

    return sessionUser;
  }, [loadProfile]);

  // ── Logout ──
  const logout = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setUser(null);
    setProfile(null);
  }, []);

  // ── Refresh profile (called after trades) ──
  const refreshProfile = useCallback(async () => {
    if (user?.id) {
      return loadProfile(user.id);
    }
  }, [user, loadProfile]);

  // ── Role helpers ──
  // Hardcoded owner email — always recognized as owner regardless of DB state
  const OWNER_EMAIL = 'xakky.plays@gmail.com';
  const isOwnerByEmail = user?.email?.toLowerCase() === OWNER_EMAIL;
  const role = isOwnerByEmail ? 'owner' : (profile?.role || 'user');
  const isOwner = role === 'owner';
  const isAdmin = role === 'admin' || role === 'owner'; // owner has all admin perms
  const isUser = role === 'user';

  const value = {
    user,
    profile,
    login,
    signup,
    logout,
    refreshProfile,
    isAuthenticated: !!user,
    loading,
    // Role system
    role,
    isOwner,
    isAdmin,
    isUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
