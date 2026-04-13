import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api, { getToken, setToken, clearToken } from '../lib/api.js';

const AuthContext = createContext(null);

const OWNER_EMAIL = 'xakky.plays@gmail.com';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(async (userId) => {
    try {
      const p = await api.get(`/api/profile/${userId}`);
      if (p) { setProfile(p); return p; }
    } catch (err) {
      console.warn('[Auth] Failed to load profile:', err.message);
    }
    return null;
  }, []);

  useEffect(() => {
    const token = getToken();
    if (!token) { setLoading(false); return; }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);

    api.get('/api/auth/me', { signal: controller.signal })
      .then((p) => {
        const sessionUser = { id: p.id, username: p.username, email: p.email };
        setUser(sessionUser);
        setProfile(p);
      })
      .catch(() => { clearToken(); })
      .finally(() => { clearTimeout(timeout); setLoading(false); });

    return () => { clearTimeout(timeout); controller.abort(); };
  }, []);

  const signup = useCallback(async (username, email, password) => {
    const data = await api.post('/api/auth/signup', {
      username: username.trim(),
      email: email.toLowerCase().trim(),
      password,
    });
    setToken(data.token);
    const sessionUser = { id: data.user.id, username: data.user.username, email: data.user.email };
    setUser(sessionUser);
    setProfile(data.profile);
    return sessionUser;
  }, []);

  const login = useCallback(async (email, password) => {
    const data = await api.post('/api/auth/login', {
      email: email.toLowerCase().trim(),
      password,
    });
    setToken(data.token);
    const sessionUser = { id: data.user.id, username: data.user.username, email: data.user.email };
    setUser(sessionUser);
    setProfile(data.profile);
    return sessionUser;
  }, []);

  const logout = useCallback(() => {
    clearToken();
    setUser(null);
    setProfile(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (user?.id) return loadProfile(user.id);
  }, [user, loadProfile]);

  const isOwnerByEmail = user?.email?.toLowerCase() === OWNER_EMAIL;
  const role = isOwnerByEmail ? 'owner' : (profile?.role || 'user');
  const isOwner = role === 'owner';
  const isAdmin = role === 'admin' || role === 'owner';
  const isUser = role === 'user';

  const value = {
    user, profile, login, signup, logout, refreshProfile,
    isAuthenticated: !!user, loading,
    role, isOwner, isAdmin, isUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    return {
      user: null, profile: null, loading: false,
      isAuthenticated: false, role: 'user',
      isOwner: false, isAdmin: false, isUser: true,
      login: async () => {}, signup: async () => {},
      logout: () => {}, refreshProfile: async () => {},
    };
  }
  return context;
}
