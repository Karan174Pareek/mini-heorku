import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { api, setUnauthorizedHandler } from '../lib/api';
import { getToken, setToken as persistToken, clearToken } from '../lib/auth';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => getToken());
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(getToken()));

  const logout = useCallback(() => {
    clearToken();
    setToken('');
    setUser(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setToken('');
      setUser(null);
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  useEffect(() => {
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);

    api
      .get('/api/auth/me', { signal: controller.signal })
      .then((data) => {
        setUser(data.user || null);
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          clearToken();
          setToken('');
          setUser(null);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [token]);

  const authenticate = useCallback(async (mode, email, password) => {
    const endpoint = mode === 'register' ? '/api/auth/register' : '/api/auth/login';
    const data = await api.post(endpoint, { email, password }, { skipAuthRedirect: true });
    persistToken(data.token);
    setToken(data.token);
    setUser(data.user);
    return data;
  }, []);

  const value = useMemo(
    () => ({
      token,
      user,
      loading,
      isAuthenticated: Boolean(user && token),
      authenticate,
      logout,
    }),
    [token, user, loading, authenticate, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
