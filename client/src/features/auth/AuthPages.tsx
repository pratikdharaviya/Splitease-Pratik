import { CURRENCY_CODES, type CurrencyCode } from '@spliteasy/shared';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAppConfig } from '../../app/useAppConfig';
import { useAuth } from '../../app/useAuth';
import { BrandMark } from '../../components/layout/BrandMark';
import { Button } from '../../components/ui/Button';
import { Input, Select } from '../../components/ui/Input';
import { extractErrorMessage, loginUser, registerUser } from '../../lib/api';

function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex items-center gap-2">
          <BrandMark size={20} />
          <span className="text-base font-semibold tracking-tight text-ink">SplitEasy</span>
        </div>

        <div className="rounded-lg border border-border bg-surface p-6">
          <h1 className="text-lg font-semibold tracking-tight text-ink">{title}</h1>
          <p className="mt-1 text-xs leading-5 text-muted">{subtitle}</p>
          <div className="mt-6">{children}</div>
        </div>

        <p className="mt-4 text-center text-xs text-muted">{footer}</p>
        <p className="mt-2 text-center text-[11px] text-muted">
          <Link to="/welcome" className="underline underline-offset-2 hover:text-ink">
            How SplitEasy works
          </Link>
          <span className="mx-2">·</span>
          <Link to="/calculator" className="underline underline-offset-2 hover:text-ink">
            Try split sandbox
          </Link>
        </p>
      </div>
    </div>
  );
}

export function LoginPage() {
  const { setSession } = useAuth();
  const { config } = useAppConfig();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const result = await loginUser({ email, password });
      setSession(result.token, result.user);
      navigate('/', { replace: true });
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not sign in.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Sign in"
      subtitle="Track shared expenses and settle balances cleanly."
      footer={
        <>
          New to SplitEasy?{' '}
          <Link to="/register" className="font-medium text-ink underline underline-offset-2">
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          id="login-email"
          type="email"
          label="Email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          required
        />
        <Input
          id="login-password"
          type="password"
          label="Password"
          placeholder="Enter your password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          required
        />

        {error && <p className="text-xs text-negative">{error}</p>}

        <Button type="submit" loading={submitting} className="w-full">
          Sign in
        </Button>

        {config.demoMode && config.demoEmail && (
          <div className="border-t border-border pt-3 text-center text-[11px] text-muted">
            Preview account:{' '}
            <button
              type="button"
              onClick={() => setEmail(config.demoEmail ?? '')}
              className="cursor-pointer font-mono text-ink underline underline-offset-2"
            >
              {config.demoEmail}
            </button>
            <p className="mt-0.5">Restricted demo mode is active on this deployment.</p>
          </div>
        )}
      </form>
    </AuthShell>
  );
}

export function RegisterPage() {
  const { setSession } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [defaultCurrency, setDefaultCurrency] = useState<CurrencyCode>('INR');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const result = await registerUser({ name, email, password, defaultCurrency });
      setSession(result.token, result.user);
      navigate('/', { replace: true });
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not create account.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Create account"
      subtitle="Start a shared ledger for flatmates, trips, or hostel bills."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-ink underline underline-offset-2">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          id="register-name"
          label="Full name"
          placeholder="Alex Carter"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoComplete="name"
          minLength={2}
          required
        />
        <Input
          id="register-email"
          type="email"
          label="Email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          required
        />
        <Input
          id="register-password"
          type="password"
          label="Password"
          placeholder="At least 8 characters"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="new-password"
          minLength={8}
          required
        />
        <Select
          id="register-currency"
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

        {error && <p className="text-xs text-negative">{error}</p>}

        <Button type="submit" loading={submitting} className="w-full">
          Create account
        </Button>
      </form>
    </AuthShell>
  );
}
