import { formatMoney, formatSignedMoney, type GroupSummary } from '@spliteasy/shared';
import { Plus, Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppShell } from '../../components/layout/AppShell';
import { Badge, EmptyState } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/useToast';
import { extractErrorMessage, fetchGroups } from '../../lib/api';
import { balanceToneClass, formatShortDate } from '../../lib/format';
import { CreateGroupModal, JoinGroupModal } from './GroupModals';

export function GroupsPage() {
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [groups, setGroups] = useState<GroupSummary[]>([]);
  const [view, setView] = useState<'active' | 'archived'>('active');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);

  useEffect(() => {
    let active = true;
    fetchGroups(true)
      .then((list) => {
        if (active) {
          setGroups(list);
          setError('');
        }
      })
      .catch((err) => {
        if (active) setError(extractErrorMessage(err, 'Could not load groups.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const activeGroups = useMemo(() => groups.filter((g) => !g.archived), [groups]);
  const archivedGroups = useMemo(() => groups.filter((g) => g.archived), [groups]);

  const filtered = useMemo(() => {
    const base = view === 'active' ? activeGroups : archivedGroups;
    const q = search.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (g) => g.name.toLowerCase().includes(q) || g.description.toLowerCase().includes(q),
    );
  }, [view, activeGroups, archivedGroups, search]);

  return (
    <AppShell groups={activeGroups.map((g) => ({ id: g.id, name: g.name }))}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs text-muted">Ledgers</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink">Groups</h1>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => setJoinOpen(true)}>
            Join by code
          </Button>
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            New group
          </Button>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-md border border-border bg-surface p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setView('active')}
            className={`cursor-pointer rounded px-3 py-1.5 font-medium transition-colors ${
              view === 'active' ? 'bg-canvas text-ink' : 'text-muted hover:text-ink'
            }`}
          >
            Active ({activeGroups.length})
          </button>
          <button
            type="button"
            onClick={() => setView('archived')}
            className={`cursor-pointer rounded px-3 py-1.5 font-medium transition-colors ${
              view === 'archived' ? 'bg-canvas text-ink' : 'text-muted hover:text-ink'
            }`}
          >
            Archived ({archivedGroups.length})
          </button>
        </div>

        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted" />
          <input
            type="search"
            placeholder="Filter groups..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9 w-full rounded-md border border-border bg-surface pr-3 pl-9 text-sm text-ink placeholder:text-muted/70 focus:border-ink focus:outline-none"
          />
        </div>
      </div>

      {error && (
        <div className="mt-6 rounded-md border border-border bg-surface px-4 py-3 text-sm text-negative">
          {error}
        </div>
      )}

      <div className="mt-6">
        {loading ? (
          <div className="h-40 animate-pulse rounded-lg border border-border bg-surface" />
        ) : filtered.length === 0 ? (
          <EmptyState
            title={
              view === 'archived'
                ? 'No archived groups'
                : activeGroups.length === 0
                  ? 'No groups yet'
                  : 'No matching groups'
            }
            description={
              view === 'archived'
                ? 'Archive completed trips or old flat ledgers from group settings to keep your sidebar tidy.'
                : activeGroups.length === 0
                  ? 'Start a group for rent, hostel mess, groceries, or a trip.'
                  : 'Try a different search term.'
            }
            action={
              view === 'active' && activeGroups.length === 0 ? (
                <>
                  <Button variant="secondary" onClick={() => setJoinOpen(true)}>
                    Join by code
                  </Button>
                  <Button onClick={() => setCreateOpen(true)}>Create group</Button>
                </>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-hidden rounded-lg border border-border bg-surface">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-canvas/60 text-[11px] font-medium uppercase tracking-wider text-muted">
                  <tr>
                    <th className="px-5 py-2.5">Name</th>
                    <th className="px-4 py-2.5">Code</th>
                    <th className="px-4 py-2.5">Members</th>
                    <th className="px-4 py-2.5 text-right">Spent</th>
                    <th className="px-4 py-2.5 text-right">Updated</th>
                    <th className="px-5 py-2.5 text-right">Your balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((group) => (
                    <tr
                      key={group.id}
                      onClick={() => navigate(`/groups/${group.id}`)}
                      className="cursor-pointer transition-colors hover:bg-canvas/60"
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2">
                          <p className="font-medium text-ink">{group.name}</p>
                          {group.archived && <Badge>Archived</Badge>}
                        </div>
                        {group.description && (
                          <p className="mt-0.5 truncate text-xs text-muted">{group.description}</p>
                        )}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-muted">
                        {group.inviteCode}
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge>{group.memberCount}</Badge>
                      </td>
                      <td className="px-4 py-3.5 text-right text-ink tabular-nums">
                        {formatMoney(group.totalSpentPaise, group.currency)}
                      </td>
                      <td className="px-4 py-3.5 text-right text-xs text-muted">
                        {formatShortDate(group.updatedAt)}
                      </td>
                      <td
                        className={`px-5 py-3.5 text-right font-medium tabular-nums ${balanceToneClass(group.myBalancePaise)}`}
                      >
                        {formatSignedMoney(group.myBalancePaise, group.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      <CreateGroupModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(group) => {
          setCreateOpen(false);
          showToast(`Created "${group.name}"`);
          navigate(`/groups/${group.id}`);
        }}
      />

      <JoinGroupModal
        open={joinOpen}
        onClose={() => setJoinOpen(false)}
        onJoined={(group) => {
          setJoinOpen(false);
          showToast(`Joined "${group.name}"`);
          navigate(`/groups/${group.id}`);
        }}
      />
    </AppShell>
  );
}
