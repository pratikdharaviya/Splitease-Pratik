import {
  EXPENSE_CATEGORY_LABELS,
  formatMoney,
  formatSignedMoney,
  type PublicGroupStatement,
} from '@spliteasy/shared';
import { Printer } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { BrandMark } from '../../components/layout/BrandMark';
import { Button } from '../../components/ui/Button';
import { extractErrorMessage, fetchPublicStatement } from '../../lib/api';
import { balanceToneClass, formatShortDate } from '../../lib/format';

export function PublicStatementPage() {
  const { token = '' } = useParams();
  const [statement, setStatement] = useState<PublicGroupStatement | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetchPublicStatement(token)
      .then((data) => {
        if (active) setStatement(data);
      })
      .catch((err) => {
        if (active) setError(extractErrorMessage(err, 'Statement not found or disabled.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="border-b border-border bg-surface print:hidden">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-6">
          <Link to="/" className="flex items-center gap-2 text-sm font-semibold text-ink">
            <BrandMark />
            <span>SplitEasy</span>
          </Link>
          <Button variant="secondary" size="sm" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" />
            Print / Save PDF
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-6 py-10">
        {loading ? (
          <div className="h-48 animate-pulse rounded-lg border border-border bg-surface" />
        ) : error ? (
          <div className="rounded-lg border border-border bg-surface p-8 text-center">
            <h1 className="text-base font-semibold text-ink">Statement unavailable</h1>
            <p className="mt-1 text-sm text-muted">{error}</p>
          </div>
        ) : statement ? (
          <article className="space-y-8 rounded-lg border border-border bg-surface p-8">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-6">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-muted">
                  Read-only statement
                </p>
                <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink">
                  {statement.name}
                </h1>
                {statement.description && (
                  <p className="mt-1 text-sm text-muted">{statement.description}</p>
                )}
              </div>
              <div className="text-right">
                <p className="text-xs text-muted">Total spent</p>
                <p className="mt-0.5 text-xl font-semibold text-ink tabular-nums">
                  {formatMoney(statement.totalSpentPaise, statement.currency)}
                </p>
                <p className="mt-1 text-[11px] text-muted">
                  Updated {formatShortDate(statement.generatedAt)}
                </p>
              </div>
            </div>

            <section>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
                Member balances
              </h2>
              <div className="mt-3 divide-y divide-border rounded-md border border-border">
                {statement.balances.map((b) => (
                  <div
                    key={b.name}
                    className="flex items-center justify-between px-4 py-2.5 text-sm"
                  >
                    <span className="font-medium text-ink">{b.name}</span>
                    <div className="flex items-center gap-6 tabular-nums">
                      <span className="hidden text-xs text-muted sm:inline">
                        Paid {formatMoney(b.paidPaise, statement.currency)}
                      </span>
                      <span className={`font-semibold ${balanceToneClass(b.netBalancePaise)}`}>
                        {formatSignedMoney(b.netBalancePaise, statement.currency)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section>
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Suggested settlement plan
                </h2>
                {statement.rawTransferCount > statement.suggestedSettlements.length && (
                  <span className="text-[11px] text-positive">
                    Simplified from {statement.rawTransferCount} to{' '}
                    {statement.suggestedSettlements.length} transfers
                  </span>
                )}
              </div>
              {statement.suggestedSettlements.length === 0 ? (
                <p className="mt-3 text-sm text-muted">All balances are settled.</p>
              ) : (
                <div className="mt-3 divide-y divide-border rounded-md border border-border">
                  {statement.suggestedSettlements.map((t, i) => (
                    <div
                      key={`${t.fromName}-${t.toName}-${i}`}
                      className="flex items-center justify-between px-4 py-2.5 text-sm"
                    >
                      <span>
                        <span className="font-medium text-ink">{t.fromName}</span>{' '}
                        <span className="text-muted">pays</span>{' '}
                        <span className="font-medium text-ink">{t.toName}</span>
                      </span>
                      <span className="font-semibold text-ink tabular-nums">
                        {formatMoney(t.amountPaise, statement.currency)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {statement.categoryBreakdown.length > 0 && (
              <section>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Spending by category
                </h2>
                <div className="mt-3 space-y-2.5">
                  {statement.categoryBreakdown.map((item) => (
                    <div key={item.category} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-ink">{EXPENSE_CATEGORY_LABELS[item.category]}</span>
                        <span className="text-muted tabular-nums">
                          {formatMoney(item.amountPaise, statement.currency)} ({item.percentage}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-canvas">
                        <div
                          className="h-full rounded-full bg-accent"
                          style={{ width: `${Math.min(100, item.percentage)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
                Recent expenses
              </h2>
              <div className="mt-3 divide-y divide-border rounded-md border border-border">
                {statement.recentExpenses.map((e) => (
                  <div key={e.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                    <div>
                      <p className="font-medium text-ink">{e.description}</p>
                      <p className="text-xs text-muted">
                        {e.paidByName} paid · {formatShortDate(e.incurredAt)} · split {e.splitCount}{' '}
                        ways
                      </p>
                    </div>
                    <span className="font-medium text-ink tabular-nums">
                      {formatMoney(e.amountPaise, statement.currency)}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            <p className="border-t border-border pt-4 text-center text-[11px] text-muted">
              Generated with SplitEasy · Emails and payment identifiers are hidden on public links.
            </p>
          </article>
        ) : null}
      </main>
    </div>
  );
}
