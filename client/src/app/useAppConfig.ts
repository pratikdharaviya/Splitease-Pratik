import type { PublicAppConfig } from '@spliteasy/shared';
import { createContext, useContext } from 'react';

export interface AppConfigContextValue {
  config: PublicAppConfig;
  isDemoRestricted: boolean;
  openUpgradeModal: (featureName?: string) => void;
}

export const DEFAULT_APP_CONFIG: PublicAppConfig = {
  demoMode: false,
  demoEmail: null,
  contactEmail: '',
  contactUrl: '',
  limits: {
    maxGroups: 2,
    maxExpensesPerGroup: 10,
  },
};

export const AppConfigContext = createContext<AppConfigContextValue | null>(null);

export function useAppConfig(): AppConfigContextValue {
  const ctx = useContext(AppConfigContext);
  if (!ctx) throw new Error('useAppConfig must be used inside AppConfigProvider.');
  return ctx;
}
