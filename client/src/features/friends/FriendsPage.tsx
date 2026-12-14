import { formatMoney, formatSignedMoney, type FriendBalanceDTO } from '@spliteasy/shared';
import { Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppShell } from '../../components/layout/AppShell';
import { Badge, EmptyState } from '../../components/ui/Badge';
import { extractErrorMessage, fetchFriends } from '../../lib/api';
import { balanceToneClass, getInitials } from '../../lib/format';

export function FriendsPage() {
  const [friends, setFriends] = useState<FriendBalanceDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchFriends()
      .then((list) => {
        if (active) {
          setFriends(list);
          setError('');
        }
      })
      .catch((err) => {
        if (active) setError(extractErrorMessage(err, 'Could not load friends.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return friends;
    return friends.filter(
      (f) => f.name.toLowerCase().includes(q) || f.email.toLowerCase().includes(q),
    );
  }, [friends, search]);

  return (
    <AppShell>
      <div>
        <p className="text-xs text-muted">People</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink">Friends</h1>
        <p className="mt-1 text-sm text-muted">
          Combined net balances across every active group you share.
        </p>
      </div>

      {friends.length > 0 && (
        <div className="relative mt-6 max-w-xs">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted" />
          <input
            type="search"
            placeholder="Search people..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9 w-full rounded-md border border-border bg-surface pr-3 pl-9 text-sm text-ink placeholder:text-muted/70 focus:border-ink focus:outline-none"
          />
        </div>
      )}

      {error && (
        <div className="mt-6 rounded-md border border-border bg-surface px-4 py-3 text-sm text-negative">
          {error}
        </div>
      )}

      <div className="mt-6">
        {loading ? (
          <div className="h-44 animate-pulse rounded-lg border border-border bg-surface" />
        ) : filtered.length === 0 ? (
          <EmptyState
            title={friends.length === 0 ? 'No shared contacts yet' : 'No matching people'}
            description={
              friends.length === 0
                ? 'Invite flatmates or friends to any group to see cross-group balances here.'
                : 'Try a different name or email.'
            }
          />
        ) : (
          <div className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
            {filtered.map((friend) => {
              const isExpanded = expandedId === friend.userId;
              return (
                <div key={friend.userId}>
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : friend.userId)}
                    className="flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-canvas/60"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border bg-canvas text-xs font-medium text-ink">
                        {getInitials(friend.name)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-sm font-medium text-ink">
                            {friend.name}
                          </span>
                          {friend.upiId && <Badge>UPI ready</Badge>}
                        </div>
                        <p className="truncate text-xs text-muted">
                          {friend.email} · {friend.sharedGroupsCount}{' '}
                          {friend.sharedGroupsCount === 1 ? 'shared group' : 'shared groups'}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <p
                        className={`text-sm font-semibold tabular-nums ${balanceToneClass(friend.netBalancePaise)}`}
                      >
                        {formatSignedMoney(friend.netBalancePaise, friend.currency)}
                      </p>
                      <p className="text-[11px] text-muted">
                        {friend.netBalancePaise > 0
                          ? 'owes you'
                          : friend.netBalancePaise < 0
                            ? 'you owe'
                            : 'settled'}
                      </p>
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="border-t border-border bg-canvas/50 px-5 py-3.5">
                      <p className="text-[11px] font-medium uppercase tracking-wider text-muted">
                        Breakdown by group
                      </p>
                      <ul className="mt-2 space-y-1.5 text-xs">
                        {friend.groups.map((g) => (
                          <li key={g.groupId} className="flex items-center justify-between gap-2">
                            <Link
                              to={`/groups/${g.groupId}`}
                              className="font-medium text-ink underline-offset-2 hover:underline"
                            >
                              {g.groupName}
                            </Link>
                            <span
                              className={`font-medium tabular-nums ${balanceToneClass(g.netBalancePaise)}`}
                            >
                              {g.netBalancePaise === 0
                                ? formatMoney(0, g.currency)
                                : formatSignedMoney(g.netBalancePaise, g.currency)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
