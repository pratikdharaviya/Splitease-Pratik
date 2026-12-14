import { EXPENSE_CATEGORY_LABELS, formatMoney, type AnalyticsOverview } from '@spliteasy/shared';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppShell } from '../../components/layout/AppShell';
import { EmptyState } from '../../components/ui/Badge';
import { extractErrorMessage, fetchAnalytics } from '../../lib/api';

export function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    fetchAnalytics()
      .then((res) => {
        if (active) {
          setData(res);
          setError('');
        }
      })
      .catch((err) => {
        if (active) setError(extractErrorMessage(err, 'Could not load analytics.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const maxMonthSpend = useMemo(() => {
    if (!data) return 1;
    return Math.max(1, ...data.monthlyTrend.map((m) => m.totalSpentPaise));
  }, [data]);

  const maxPayerSpend = useMemo(() => {
    if (!data) return 1;
    return Math.max(1, ...data.topPayers.map((p) => p.paidPaise));
  }, [data]);

  return (
    <AppShell>
      <div>
        <p className="text-xs text-muted">Insights</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink">Analytics</h1>
        <p className="mt-1 text-sm text-muted">
          Spending patterns, monthly trend, and contribution breakdown in your default currency.
        </p>
      </div>

      {error && (
        <div className="mt-6 rounded-md border border-border bg-surface px-4 py-3 text-sm text-negative">
          {error}
        </div>
      )}

      {loading ? (
        <div className="mt-8 grid gap-4 sm:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-lg border border-border bg-surface"
            />
          ))}
        </div>
      ) : data && data.expenseCount === 0 ? (
        <div className="mt-8">
          <EmptyState
            title="Not enough data yet"
            description="Add a few shared expenses to see monthly trends, category breakdowns, and contributor stats."
          />
        </div>
      ) : data ? (
        <>
          <div className="mt-8 grid gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-2 lg:grid-cols-4">
            <div className="bg-surface p-5">
              <p className="text-xs text-muted">Total group spend</p>
              <p className="mt-2 text-xl font-semibold text-ink tabular-nums">
                {formatMoney(data.totalSpentPaise, data.currency)}
              </p>
            </div>
            <div className="bg-surface p-5">
              <p className="text-xs text-muted">Your total paid</p>
              <p className="mt-2 text-xl font-semibold text-ink tabular-nums">
                {formatMoney(data.myTotalPaidPaise, data.currency)}
              </p>
            </div>
            <div className="bg-surface p-5">
              <p className="text-xs text-muted">Your true share</p>
              <p className="mt-2 text-xl font-semibold text-ink tabular-nums">
                {formatMoney(data.myTotalSharePaise, data.currency)}
              </p>
            </div>
            <div className="bg-surface p-5">
              <p className="text-xs text-muted">Average expense</p>
              <p className="mt-2 text-xl font-semibold text-ink tabular-nums">
                {formatMoney(data.averageExpensePaise, data.currency)}
              </p>
            </div>
          </div>

          {/* 6-month trend */}
          <section className="mt-6 rounded-lg border border-border bg-surface p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold text-ink">6-month spending trend</h2>
              <span className="text-xs text-muted">{data.currency} · active expenses</span>
            </div>
            <div className="mt-6 grid grid-cols-6 items-end gap-3 sm:gap-6">
              {data.monthlyTrend.map((point) => {
                const heightPct =
                  point.totalSpentPaise > 0
                    ? Math.max(6, Math.round((point.totalSpentPaise / maxMonthSpend) * 100))
                    : 0;
                return (
                  <div key={point.month} className="flex flex-col items-center gap-2">
                    <span className="text-[10px] text-muted tabular-nums">
                      {point.totalSpentPaise > 0
                        ? formatMoney(point.totalSpentPaise, data.currency).replace(/\.00$/, '')
                        : '—'}
                    </span>
                    <div className="flex h-36 w-full max-w-14 items-end rounded bg-canvas">
                      <div
                        className="w-full rounded bg-accent transition-all"
                        style={{ height: `${heightPct}%` }}
                        title={`${point.label}: ${formatMoney(point.totalSpentPaise, data.currency)}`}
                      />
                    </div>
                    <span className="text-xs font-medium text-muted">{point.label}</span>
                  </div>
                );
              })}
            </div>
          </section>

          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            {/* Category breakdown */}
            <section className="rounded-lg border border-border bg-surface p-6">
              <h2 className="text-sm font-semibold text-ink">By category</h2>
              <div className="mt-4 space-y-3.5">
                {data.categoryBreakdown.map((item) => (
                  <div key={item.category} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-ink">
                        {EXPENSE_CATEGORY_LABELS[item.category]}{' '}
                        <span className="font-normal text-muted">({item.count})</span>
                      </span>
                      <span className="text-muted tabular-nums">
                        {formatMoney(item.amountPaise, data.currency)} · {item.percentage}%
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded bg-canvas">
                      <div
                        className="h-full rounded bg-accent"
                        style={{ width: `${Math.min(100, item.percentage)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Top payers */}
            <section className="rounded-lg border border-border bg-surface p-6">
              <h2 className="text-sm font-semibold text-ink">Contribution leaderboard</h2>
              <p className="mt-0.5 text-xs text-muted">Total paid upfront vs. consumed share</p>
              <div className="mt-4 space-y-3.5">
                {data.topPayers.map((payer) => (
                  <div key={payer.name} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-ink">{payer.name}</span>
                      <span className="text-muted tabular-nums">
                        Paid {formatMoney(payer.paidPaise, data.currency)} · Share{' '}
                        {formatMoney(payer.sharePaise, data.currency)}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded bg-canvas">
                      <div
                        className="h-full rounded bg-accent"
                        style={{
                          width: `${Math.min(100, Math.round((payer.paidPaise / maxPayerSpend) * 100))}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Groups leaderboard */}
          <section className="mt-6 overflow-hidden rounded-lg border border-border bg-surface">
            <div className="border-b border-border px-6 py-4">
              <h2 className="text-sm font-semibold text-ink">Spend by group</h2>
            </div>
            <div className="divide-y divide-border">
              {data.topGroups.map((g) => (
                <Link
                  key={g.groupId}
                  to={`/groups/${g.groupId}`}
                  className="flex items-center justify-between px-6 py-3 text-sm transition-colors hover:bg-canvas/60"
                >
                  <div>
                    <p className="font-medium text-ink">{g.name}</p>
                    <p className="text-xs text-muted">
                      {g.expenseCount} {g.expenseCount === 1 ? 'expense' : 'expenses'}
                    </p>
                  </div>
                  <span className="font-semibold text-ink tabular-nums">
                    {formatMoney(g.totalSpentPaise, g.currency)}
                  </span>
                </Link>
              ))}
            </div>
          </section>
        </>
      ) : null}
    </AppShell>
  );
}
