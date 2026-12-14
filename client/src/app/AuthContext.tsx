import type { UserSummary } from '@spliteasy/shared';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { fetchMe, getStoredToken, setStoredToken } from '../lib/api';
import { AuthContext } from './useAuth';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserSummary | null>(null);
  const [loading, setLoading] = useState<boolean>(() => Boolean(getStoredToken()));

  useEffect(() => {
    const token = getStoredToken();
    if (!token) return;

    let active = true;
    fetchMe()
      .then((me) => {
        if (active) setUser(me);
      })
      .catch(() => {
        setStoredToken(null);
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const setSession = useCallback((token: string, nextUser: UserSummary) => {
    setStoredToken(token);
    setUser(nextUser);
  }, []);

  const updateUser = useCallback((nextUser: UserSummary) => {
    setUser(nextUser);
  }, []);

  const logout = useCallback(() => {
    setStoredToken(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, setSession, updateUser, logout }}>
      {children}
    </AuthContext.Provider>
  );
}
