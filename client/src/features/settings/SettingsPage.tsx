import { CURRENCY_CODES, type CurrencyCode } from '@spliteasy/shared';
import { Lock, Moon, Sun } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useAppConfig } from '../../app/useAppConfig';
import { useAuth } from '../../app/useAuth';
import { useTheme } from '../../app/useTheme';
import { AppShell } from '../../components/layout/AppShell';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input, Select } from '../../components/ui/Input';
import { useToast } from '../../components/ui/useToast';
import { changePassword, extractErrorMessage, updateProfile } from '../../lib/api';

export function SettingsPage() {
  const { user, updateUser, logout } = useAuth();
  const { isDemoRestricted, openUpgradeModal } = useAppConfig();
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();

  const [name, setName] = useState(user?.name ?? '');
  const [defaultCurrency, setDefaultCurrency] = useState<CurrencyCode>(
    user?.defaultCurrency ?? 'INR',
  );
  const [upiId, setUpiId] = useState(user?.upiId ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwdSaving, setPwdSaving] = useState(false);
  const [pwdError, setPwdError] = useState('');

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setSaving(true);
    try {
      const updated = await updateProfile({
        name: name.trim(),
        defaultCurrency,
        upiId: upiId.trim(),
      });
      updateUser(updated);
      showToast('Profile saved');
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not update profile.'));
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordChange = async (event: FormEvent) => {
    event.preventDefault();
    if (isDemoRestricted) {
      openUpgradeModal('Changing password');
      return;
    }
    setPwdError('');
    if (newPassword !== confirmPassword) {
      setPwdError('New passwords do not match.');
      return;
    }
    setPwdSaving(true);
    try {
      await changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showToast('Password updated');
    } catch (err) {
      setPwdError(extractErrorMessage(err, 'Could not update password.'));
    } finally {
      setPwdSaving(false);
    }
  };

  return (
    <AppShell>
      <div>
        <p className="text-xs text-muted">Account</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink">Settings</h1>
      </div>

      <div className="mt-8 grid max-w-2xl gap-6">
        <form
          onSubmit={handleSave}
          className="space-y-4 rounded-lg border border-border bg-surface p-6"
        >
          <div>
            <h2 className="text-sm font-semibold text-ink">Profile & payments</h2>
            <p className="mt-0.5 text-xs text-muted">
              Add your UPI ID so friends can scan and settle directly from any group balance.
            </p>
          </div>

          <Input
            id="settings-name"
            label="Full name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            minLength={2}
            required
          />

          <Input
            id="settings-email"
            label="Email"
            value={user?.email ?? ''}
            disabled
            hint="Email cannot be changed."
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              id="settings-currency"
              label="Default currency"
              value={defaultCurrency}
              onChange={(e) => setDefaultCurrency(e.target.value as CurrencyCode)}
            >
              {CURRENCY_CODES.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </Select>

            <Input
              id="settings-upi"
              label="UPI ID (optional)"
              placeholder="name@okicici"
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              hint="Shown only to members inside your shared groups."
            />
          </div>

          {error && <p className="text-xs text-negative">{error}</p>}

          <div className="flex justify-end pt-2">
            <Button type="submit" loading={saving}>
              Save changes
            </Button>
          </div>
        </form>

        <form
          onSubmit={handlePasswordChange}
          className="space-y-4 rounded-lg border border-border bg-surface p-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-ink">Security & password</h2>
              <p className="mt-0.5 text-xs text-muted">
                {isDemoRestricted
                  ? 'Password changes are locked on demo accounts so shared preview access stays intact.'
                  : 'Use a strong password of at least 8 characters.'}
              </p>
            </div>
            {isDemoRestricted && (
              <Badge>
                <Lock className="mr-1 h-3 w-3" />
                Locked in demo
              </Badge>
            )}
          </div>
          <Input
            id="pwd-current"
            type="password"
            label="Current password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            disabled={isDemoRestricted}
            required={!isDemoRestricted}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              id="pwd-new"
              type="password"
              label="New password"
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              disabled={isDemoRestricted}
              required={!isDemoRestricted}
            />
            <Input
              id="pwd-confirm"
              type="password"
              label="Confirm new password"
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              disabled={isDemoRestricted}
              required={!isDemoRestricted}
            />
          </div>
          {pwdError && <p className="text-xs text-negative">{pwdError}</p>}
          <div className="flex justify-end">
            {isDemoRestricted ? (
              <Button
                type="button"
                variant="secondary"
                onClick={() => openUpgradeModal('Changing password')}
              >
                <Lock className="h-3.5 w-3.5" />
                Unlock in full version
              </Button>
            ) : (
              <Button type="submit" variant="secondary" loading={pwdSaving}>
                Update password
              </Button>
            )}
          </div>
        </form>

        <section className="flex items-center justify-between rounded-lg border border-border bg-surface px-6 py-4">
          <div>
            <h2 className="text-sm font-semibold text-ink">Appearance</h2>
            <p className="mt-0.5 text-xs text-muted">
              Currently using {theme === 'dark' ? 'dark' : 'light'} ledger theme.
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={toggleTheme}>
            {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            {theme === 'dark' ? 'Light mode' : 'Dark mode'}
          </Button>
        </section>

        <div className="flex justify-start">
          <Button variant="secondary" onClick={logout}>
            Sign out
          </Button>
        </div>
      </div>
    </AppShell>
  );
}
