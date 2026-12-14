import {
  EXPENSE_CATEGORY_LABELS,
  formatMoney,
  formatSignedMoney,
  type DashboardSummary,
  type GroupDetail,
  type PendingTransferItem,
} from '@spliteasy/shared';
import { ArrowRight, BellRing, Plus, QrCode } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../app/useAuth';
import { AppShell } from '../../components/layout/AppShell';
import { Badge, EmptyState } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/useToast';
import {
  extractErrorMessage,
  fetchDashboard,
  fetchGroupDetail,
  sendPaymentReminder,
  type ExpenseInputPayload,
} from '../../lib/api';
import { balanceLabel, balanceToneClass, formatShortDate } from '../../lib/format';
import { ExpenseModal } from '../expenses/ExpenseModal';
import { QuickAddModal } from '../expenses/QuickAddModal';
import { CreateGroupModal, JoinGroupModal } from '../groups/GroupModals';
import { SettleUpModal } from '../settlements/SettleUpModal';

export function OverviewPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);

  const [expenseModalState, setExpenseModalState] = useState<{
    group: GroupDetail;
    draft?: Partial<ExpenseInputPayload>;
  } | null>(null);

  const [settleTarget, setSettleTarget] = useState<{
    group: GroupDetail;
    transfer: PendingTransferItem;
    tab: 'record' | 'upi';
  } | null>(null);

  const load = useCallback(async () => {
    setError('');
    try {
      const summary = await fetchDashboard();
      setData(summary);
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not load overview.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchDashboard()
      .then((summary) => {
        if (active) {
          setData(summary);
          setError('');
        }
      })
      .catch((err) => {
        if (active) setError(extractErrorMessage(err, 'Could not load overview.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleOpenSettle = async (transfer: PendingTransferItem, tab: 'record' | 'upi') => {
    try {
      const detail = await fetchGroupDetail(transfer.groupId);
      setSettleTarget({ group: detail, transfer, tab });
    } catch (err) {
      showToast(extractErrorMessage(err, 'Could not open settlement dialog.'), 'error');
    }
  };

  return (
    <AppShell
      groups={data?.groups.map((g) => ({ id: g.id, name: g.name }))}
      unreadCount={data?.unreadNotificationsCount}
      onOpenQuickAdd={() => setQuickAddOpen(true)}
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs text-muted">Overview</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink">
            {user ? `Hello, ${user.name.split(' ')[0]}` : 'Overview'}
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setJoinOpen(true)}>
            Join by code
          </Button>
          <Button variant="secondary" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            New group
          </Button>
          {data && data.groups.length > 0 && (
            <Button onClick={() => setQuickAddOpen(true)}>Quick add</Button>
          )}
        </div>
      </div>

      {error && (
        <div className="mt-6 rounded-md border border-red-200 bg-red-50/50 px-4 py-3 text-sm text-negative">
          {error}
        </div>
      )}

      {loading ? (
        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="h-24 animate-pulse rounded-lg border border-border bg-surface"
            />
          ))}
        </div>
      ) : data ? (
        <>
          {data.pendingConfirmationsCount > 0 && (
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface px-5 py-3 text-sm">
              <span className="text-ink">
                You have <strong className="font-semibold">{data.pendingConfirmationsCount}</strong>{' '}
                reported {data.pendingConfirmationsCount === 1 ? 'payment' : 'payments'} awaiting
                your confirmation.
              </span>
              <Link
                to="/notifications"
                className="text-xs font-medium text-ink underline underline-offset-2"
              >
                Review now
              </Link>
            </div>
          )}

          {/* Summary strip */}
          <div className="mt-8 grid gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-3">
            <div className="bg-surface p-5">
              <p className="text-xs text-muted">Net balance</p>
              <p
                className={`mt-2 text-2xl font-semibold tracking-tight tabular-nums ${balanceToneClass(data.netBalancePaise)}`}
              >
                {formatSignedMoney(data.netBalancePaise, data.currency)}
              </p>
              <p className="mt-1 text-xs text-muted">{balanceLabel(data.netBalancePaise)}</p>
            </div>
            <div className="bg-surface p-5">
              <p className="text-xs text-muted">You are owed</p>
              <p className="mt-2 text-2xl font-semibold tracking-tight text-positive tabular-nums">
                {formatMoney(data.owedToYouPaise, data.currency)}
              </p>
              <p className="mt-1 text-xs text-muted">
                Across {data.activeGroupCount} {data.activeGroupCount === 1 ? 'group' : 'groups'}
              </p>
            </div>
            <div className="bg-surface p-5">
              <p className="text-xs text-muted">You owe</p>
              <p className="mt-2 text-2xl font-semibold tracking-tight text-negative tabular-nums">
                {formatMoney(data.youOwePaise, data.currency)}
              </p>
              <p className="mt-1 text-xs text-muted">
                {data.totalExpensesCount}{' '}
                {data.totalExpensesCount === 1 ? 'expense logged' : 'expenses logged'}
              </p>
            </div>
          </div>

          {data.hasMixedCurrencies && (
            <p className="mt-2 text-[11px] text-muted">
              Totals above reflect your default currency ({data.currency}). Individual groups below
              always display their own currency.
            </p>
          )}

          {data.groups.length === 0 ? (
            <div className="mt-8">
              <EmptyState
                title="No shared groups yet"
                description="Create a group for your flat, hostel mess, or weekend trip — or join one using an invite code."
                action={
                  <>
                    <Button variant="secondary" onClick={() => setJoinOpen(true)}>
                      Join by code
                    </Button>
                    <Button onClick={() => setCreateOpen(true)}>Create your first group</Button>
                  </>
                }
              />
            </div>
          ) : (
            <>
              <div className="mt-8 grid gap-6 lg:grid-cols-2">
                {/* Pending simplified transfers */}
                <section className="rounded-lg border border-border bg-surface">
                  <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
                    <div>
                      <h2 className="text-sm font-semibold text-ink">Pending settlements</h2>
                      <p className="text-[11px] text-muted">Simplified via greedy optimization</p>
                    </div>
                  </div>
                  {data.pendingTransfers.length === 0 ? (
                    <div className="px-5 py-10 text-center text-xs text-muted">
                      All balances are settled up.
                    </div>
                  ) : (
                    <ul className="divide-y divide-border">
                      {data.pendingTransfers.map((transfer, idx) => {
                        const iOwe = transfer.fromUserId === user?.id;
                        return (
                          <li
                            key={`${transfer.groupId}-${transfer.fromUserId}-${transfer.toUserId}-${idx}`}
                            className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                          >
                            <div className="min-w-0">
                              <p className="text-sm text-ink">
                                <span className="font-medium">
                                  {iOwe ? 'You' : transfer.fromName}
                                </span>{' '}
                                <span className="text-muted">→</span>{' '}
                                <span className="font-medium">
                                  {transfer.toUserId === user?.id ? 'you' : transfer.toName}
                                </span>
                              </p>
                              <Link
                                to={`/groups/${transfer.groupId}`}
                                className="text-[11px] text-muted hover:text-ink"
                              >
                                {transfer.groupName}
                              </Link>
                            </div>
                            <div className="flex items-center gap-2">
                              <span
                                className={`text-sm font-semibold tabular-nums ${iOwe ? 'text-negative' : 'text-positive'}`}
                              >
                                {formatMoney(transfer.amountPaise, transfer.currency)}
                              </span>
                              {iOwe && transfer.currency === 'INR' && (
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => handleOpenSettle(transfer, 'upi')}
                                  title="Pay via UPI QR"
                                >
                                  <QrCode className="h-3.5 w-3.5" />
                                  UPI
                                </Button>
                              )}
                              {!iOwe && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  title={`Send reminder to ${transfer.fromName}`}
                                  onClick={async () => {
                                    try {
                                      await sendPaymentReminder(
                                        transfer.groupId,
                                        transfer.fromUserId,
                                        transfer.amountPaise,
                                      );
                                      showToast(`Reminder sent to ${transfer.fromName}`);
                                    } catch (err) {
                                      showToast(extractErrorMessage(err), 'error');
                                    }
                                  }}
                                >
                                  <BellRing className="h-3.5 w-3.5" />
                                  Remind
                                </Button>
                              )}
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => handleOpenSettle(transfer, 'record')}
                              >
                                Settle
                              </Button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>

                {/* Recent expenses */}
                <section className="rounded-lg border border-border bg-surface">
                  <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
                    <div>
                      <h2 className="text-sm font-semibold text-ink">Recent expenses</h2>
                      <p className="text-[11px] text-muted">Latest activity across your groups</p>
                    </div>
                  </div>
                  {data.recentExpenses.length === 0 ? (
                    <div className="px-5 py-10 text-center text-xs text-muted">
                      No expenses recorded yet. Press{' '}
                      <kbd className="rounded border border-border bg-canvas px-1 py-0.5 font-mono text-[10px]">
                        Ctrl+K
                      </kbd>{' '}
                      to add one quickly.
                    </div>
                  ) : (
                    <ul className="divide-y divide-border">
                      {data.recentExpenses.slice(0, 6).map((expense) => {
                        const mySplit = expense.splits.find((s) => s.userId === user?.id);
                        const netForMe =
                          (expense.paidBy.id === user?.id ? expense.amountPaise : 0) -
                          (mySplit?.amountPaise ?? 0);

                        return (
                          <li key={expense.id}>
                            <Link
                              to={`/groups/${expense.groupId}`}
                              className="flex items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-canvas/60"
                            >
                              <div className="min-w-0">
                                <p className="truncate text-sm font-medium text-ink">
                                  {expense.description}
                                </p>
                                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                                  <span>{expense.groupName}</span>
                                  <span>·</span>
                                  <span>
                                    {expense.paidBy.id === user?.id ? 'You' : expense.paidBy.name}{' '}
                                    paid
                                  </span>
                                  <span>·</span>
                                  <span>{formatShortDate(expense.incurredAt)}</span>
                                </div>
                              </div>
                              <div className="shrink-0 text-right">
                                <p className="text-sm font-medium text-ink tabular-nums">
                                  {formatMoney(expense.amountPaise, expense.currency)}
                                </p>
                                <p
                                  className={`text-[11px] tabular-nums ${balanceToneClass(netForMe)}`}
                                >
                                  {netForMe === 0
                                    ? EXPENSE_CATEGORY_LABELS[expense.category]
                                    : formatSignedMoney(netForMe, expense.currency)}
                                </p>
                              </div>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              </div>

              {/* Groups table */}
              <section className="mt-8 overflow-hidden rounded-lg border border-border bg-surface">
                <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
                  <h2 className="text-sm font-semibold text-ink">Groups</h2>
                  <Link
                    to="/groups"
                    className="inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-ink"
                  >
                    View all
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-border bg-canvas/60 text-[11px] font-medium uppercase tracking-wider text-muted">
                      <tr>
                        <th className="px-5 py-2.5">Group</th>
                        <th className="px-4 py-2.5">Members</th>
                        <th className="px-4 py-2.5 text-right">Total spent</th>
                        <th className="px-5 py-2.5 text-right">Your balance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {data.groups.map((group) => (
                        <tr
                          key={group.id}
                          onClick={() => navigate(`/groups/${group.id}`)}
                          className="cursor-pointer transition-colors hover:bg-canvas/60"
                        >
                          <td className="px-5 py-3.5">
                            <p className="font-medium text-ink">{group.name}</p>
                            {group.description && (
                              <p className="mt-0.5 truncate text-xs text-muted">
                                {group.description}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3.5">
                            <Badge>{group.memberCount}</Badge>
                          </td>
                          <td className="px-4 py-3.5 text-right text-ink tabular-nums">
                            {formatMoney(group.totalSpentPaise, group.currency)}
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
              </section>
            </>
          )}
        </>
      ) : null}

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

      {user && data && (
        <QuickAddModal
          open={quickAddOpen}
          onClose={() => setQuickAddOpen(false)}
          groups={data.groups}
          currentUserId={user.id}
          onAdded={() => {
            showToast('Expense added');
            void load();
          }}
          onOpenFullForm={(group, draft) => setExpenseModalState({ group, draft })}
        />
      )}

      {user && expenseModalState && (
        <ExpenseModal
          open={Boolean(expenseModalState)}
          onClose={() => setExpenseModalState(null)}
          groupId={expenseModalState.group.id}
          currency={expenseModalState.group.currency}
          members={expenseModalState.group.members}
          currentUserId={user.id}
          initialDraft={expenseModalState.draft}
          onSaved={() => {
            setExpenseModalState(null);
            showToast('Expense added');
            void load();
          }}
        />
      )}

      {settleTarget && (
        <SettleUpModal
          open={Boolean(settleTarget)}
          onClose={() => setSettleTarget(null)}
          groupId={settleTarget.group.id}
          groupName={settleTarget.group.name}
          currency={settleTarget.group.currency}
          members={settleTarget.group.members}
          initialFromUserId={settleTarget.transfer.fromUserId}
          initialToUserId={settleTarget.transfer.toUserId}
          initialAmountPaise={settleTarget.transfer.amountPaise}
          initialTab={settleTarget.tab}
          onSaved={() => {
            setSettleTarget(null);
            showToast('Settlement recorded');
            void load();
          }}
        />
      )}
    </AppShell>
  );
}
