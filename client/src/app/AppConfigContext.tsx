import type { PublicAppConfig } from '@spliteasy/shared';
import { ExternalLink, Lock, Mail } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { fetchAppConfig } from '../lib/api';
import { AppConfigContext, DEFAULT_APP_CONFIG } from './useAppConfig';
import { useAuth } from './useAuth';

export function AppConfigProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [config, setConfig] = useState<PublicAppConfig>(DEFAULT_APP_CONFIG);
  const [modalFeature, setModalFeature] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchAppConfig()
      .then((res) => {
        if (active) setConfig(res);
      })
      .catch(() => {
        // keep safe defaults if config endpoint is momentarily unreachable
      });
    return () => {
      active = false;
    };
  }, []);

  const isDemoRestricted = Boolean(config.demoMode || user?.isDemo);

  const openUpgradeModal = useCallback((featureName = 'Full production access') => {
    setModalFeature(featureName);
  }, []);

  return (
    <AppConfigContext.Provider value={{ config, isDemoRestricted, openUpgradeModal }}>
      {children}

      <Modal
        open={modalFeature !== null}
        onClose={() => setModalFeature(null)}
        title="Available in the full version"
        description="This workspace is running in restricted demo preview mode."
        maxWidth="sm"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-md border border-border bg-canvas p-3.5 text-xs">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-ink" />
            <div>
              <p className="font-medium text-ink">{modalFeature}</p>
              <p className="mt-1 leading-5 text-muted">
                Preview deployments cap usage at {config.limits.maxGroups} groups and{' '}
                {config.limits.maxExpensesPerGroup} expenses per group, and lock exports, public
                sharing, recurring billing, and destructive actions.
              </p>
            </div>
          </div>

          <ul className="space-y-1.5 text-xs text-muted">
            <li>· Unlimited groups, members, and expense history</li>
            <li>· Excel-ready CSV exports & shareable read-only statements</li>
            <li>· Automated recurring bills & permanent record management</li>
            <li>· Full deployment under your own domain & MongoDB cluster</li>
          </ul>

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            {config.contactEmail && (
              <a
                href={`mailto:${config.contactEmail}?subject=SplitEasy%20Full%20Access`}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-surface px-3 text-sm font-medium text-ink hover:bg-canvas"
              >
                <Mail className="h-3.5 w-3.5" />
                Email us
              </a>
            )}
            {config.contactUrl && (
              <a
                href={config.contactUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-accent px-3.5 text-sm font-medium text-accent-fg hover:opacity-90"
              >
                Contact us
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
            {!config.contactEmail && !config.contactUrl && (
              <Button onClick={() => setModalFeature(null)}>Got it</Button>
            )}
          </div>
        </div>
      </Modal>
    </AppConfigContext.Provider>
  );
}
