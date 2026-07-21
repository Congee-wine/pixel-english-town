'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { signIn, signOut } from 'next-auth/react';

import { clearAuthToken, getCurrentUser, login as loginRequest, register as registerRequest, saveAuthToken } from './auth.api';
import type { AuthStatus, AuthUser } from './auth.types';

type AuthContextValue = {
  user: AuthUser | null;
  status: AuthStatus;
  login: (input: { email: string; password: string }) => Promise<void>;
  register: (input: { email: string; password: string; name?: string }) => Promise<void>;
  logout: () => void;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [status, setStatus] = useState<AuthStatus>('loading');

  useEffect(() => {
    getCurrentUser()
      .then((currentUser) => {
        setUser(currentUser);
        setStatus(currentUser ? 'authenticated' : 'unauthenticated');
      })
      .catch(() => {
        clearAuthToken();
        setUser(null);
        setStatus('unauthenticated');
      });
  }, []);

  const authenticate = useCallback(async (request: () => Promise<{ user: AuthUser; token: string }>) => {
    const result = await request();
    saveAuthToken(result.token);
    setUser(result.user);
    setStatus('authenticated');
  }, []);

  const login = useCallback(async (input: { email: string; password: string }) => {
    await authenticate(() => loginRequest(input));
    await signIn('credentials', { redirect: false, ...input });
  }, [authenticate]);
  const register = useCallback(async (input: { email: string; password: string; name?: string }) => {
    await authenticate(() => registerRequest(input));
    await signIn('credentials', { redirect: false, email: input.email, password: input.password });
  }, [authenticate]);
  const logout = useCallback(() => {
    clearAuthToken();
    setUser(null);
    setStatus('unauthenticated');
    void signOut({ redirect: false });
  }, []);

  const value = useMemo(() => ({ user, status, login, register, logout }), [user, status, login, register, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth 必须在 AuthProvider 内使用。');
  return context;
}
