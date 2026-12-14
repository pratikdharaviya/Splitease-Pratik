import type { UserSummary } from '@spliteasy/shared';
import { createContext, useContext } from 'react';

export interface AuthContextValue {
  user: UserSummary | null;
  loading: boolean;
  setSession: (token: string, user: UserSummary) => void;
  updateUser: (user: UserSummary) => void;
  logout: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider.');
  return ctx;
}
