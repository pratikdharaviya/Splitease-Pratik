import { formatMoney, type ActivityLogDTO, type GroupSummary } from '@spliteasy/shared';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppShell } from '../../components/layout/AppShell';
import { EmptyState } from '../../components/ui/Badge';
import { extractErrorMessage, fetchGlobalActivity, fetchGroups } from '../../lib/api';
import { formatRelativeTime } from '../../lib/format';

const ACTION_FILTERS: Array<{ value: string; label: string }> = [
  { value: 'all', label: 'All events' },
  { value: 'expense_added', label: 'Expenses added' },
  { value: 'expense_updated', label: 'Expenses edited' },
  { value: 'expense_deleted', label: 'Moved to trash' },
  { value: 'comment_added', label: 'Comments' },
  { value: 'settlement_reported', label: 'Payment reports' },
  { value: 'settlement_confirmed', label: 'Confirmed payments' },
  { value: 'reminder_sent', label: 'Reminders' },
];

export function ActivityPage() {
  const [logs, setLogs] = useState<ActivityLogDTO[]>([]);
  const [groups, setGroups] = useState<GroupSummary[]>([]);
  const [groupFilter, setGroupFilter] = useState('all');
  const [actionFilter, setActionFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    fetchGroups(true)
      .then((list) => {
        if (active) setGroups(list);
      })
      .catch(() => {
        // non-blocking
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetchGlobalActivity({
      ...(groupFilter !== 'all' ? { groupId: groupFilter } : {}),
      ...(actionFilter !== 'all' ? { action: actionFilter } : {}),
    })
      .then((list) => {
        if (active) {
          setLogs(list);
          setError('');
        }
      })
      .catch((err) => {
        if (active) setError(extractErrorMessage(err, 'Could not load activity.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [groupFilter, actionFilter]);

  return (
    <AppShell groups={groups.filter((g) => !g.archived).map((g) => ({ id: g.id, name: g.name }))}>
      <div>
        <p className="text-xs text-muted">Audit trail</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink">Activity</h1>
        <p className="mt-1 text-sm text-muted">
          Chronological history across all your groups, including edits, comments, and
          confirmations.
        </p>
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        <select
          value={groupFilter}
          onChange={(e) => setGroupFilter(e.target.value)}
          className="h-9 rounded-md border border-border bg-surface px-3 text-sm text-ink focus:border-ink focus:outline-none"
        >
          <option value="all">All groups</option>
          {groups.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
        <select
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          className="h-9 rounded-md border border-border bg-surface px-3 text-sm text-ink focus:border-ink focus:outline-none"
        >
          {ACTION_FILTERS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div className="mt-6 rounded-md border border-border bg-surface px-4 py-3 text-sm text-negative">
          {error}
        </div>
      )}

      <div className="mt-6">
        {loading ? (
          <div className="h-44 animate-pulse rounded-lg border border-border bg-surface" />
        ) : logs.length === 0 ? (
          <EmptyState
            title="No matching activity"
            description="Expenses, comments, settlements, and member changes will appear here."
          />
        ) : (
          <ol className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
            {logs.map((entry) => (
              <li
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 text-sm"
              >
                <div className="min-w-0">
                  <p className="text-ink">{entry.summary}</p>
                  {entry.groupName && (
                    <Link
                      to={`/groups/${entry.groupId}`}
                      className="text-xs text-muted hover:text-ink"
                    >
                      {entry.groupName}
                    </Link>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-3 text-xs">
                  {entry.amountPaise !== undefined && entry.currency && (
                    <span className="font-medium text-ink tabular-nums">
                      {formatMoney(entry.amountPaise, entry.currency)}
                    </span>
                  )}
                  <span className="text-muted">{formatRelativeTime(entry.createdAt)}</span>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </AppShell>
  );
}
