import {
  CURRENCY_CODES,
  EXPENSE_CATEGORIES,
  EXPENSE_CATEGORY_LABELS,
  formatMoney,
  formatSignedMoney,
  paiseToDecimalString,
  parseMoneyToPaise,
  type ActivityLogDTO,
  type CurrencyCode,
  type ExpenseCategory,
  type ExpenseDTO,
  type GroupDetail,
  type GroupSummary,
  type RecurringRuleDTO,
  type SettlementDTO,
  type SettlementTransfer,
} from '@spliteasy/shared';
import {
  Archive,
  BellRing,
  Check,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Lock,
  MessageSquare,
  Pause,
  Pencil,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAppConfig } from '../../app/useAppConfig';
import { useAuth } from '../../app/useAuth';
import { AppShell } from '../../components/layout/AppShell';
import { Badge, EmptyState } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input, Select, Textarea } from '../../components/ui/Input';
import { ConfirmDialog } from '../../components/ui/Modal';
import { useToast } from '../../components/ui/useToast';
import {
  addGroupMember,
  cancelSettlement,
  confirmSettlement,
  deleteExpense,
  deleteGroup,
  deleteRecurringRule,
  deleteSettlement,
  downloadGroupCsv,
  extractErrorMessage,
  fetchGroupActivity,
  fetchGroupDetail,
  fetchGroupExpenses,
  fetchGroupSettlements,
  fetchGroups,
  fetchRecurringRules,
  regenerateInviteCode,
  removeGroupMember,
  restoreExpense,
  runRecurringRuleNow,
  sendPaymentReminder,
  toggleRecurringRule,
  updateGroup,
  updateGroupShare,
  type ExpenseInputPayload,
} from '../../lib/api';
import {
  balanceToneClass,
  formatRelativeTime,
  formatShortDate,
  getInitials,
} from '../../lib/format';
import { ExpenseComments } from '../expenses/ExpenseComments';
import { ExpenseModal } from '../expenses/ExpenseModal';
import { QuickAddModal } from '../expenses/QuickAddModal';
import { RecurringRuleModal } from '../recurring/RecurringRuleModal';
import { SettleUpModal } from '../settlements/SettleUpModal';

type TabKey = 'ledger' | 'balances' | 'recurring' | 'members' | 'activity' | 'settings';

export function GroupDetailPage() {
  const { groupId = '' } = useParams();
  const { user } = useAuth();
  const { isDemoRestricted, openUpgradeModal } = useAppConfig();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [tab, setTab] = useState<TabKey>('ledger');
  const [ledgerView, setLedgerView] = useState<'active' | 'trash'>('active');
  const [sidebarGroups, setSidebarGroups] = useState<GroupSummary[]>([]);
  const [group, setGroup] = useState<GroupDetail | null>(null);
  const [expenses, setExpenses] = useState<ExpenseDTO[]>([]);
  const [trashedExpenses, setTrashedExpenses] = useState<ExpenseDTO[]>([]);
  const [settlements, setSettlements] = useState<SettlementDTO[]>([]);
  const [recurringRules, setRecurringRules] = useState<RecurringRuleDTO[]>([]);
  const [activity, setActivity] = useState<ActivityLogDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Ledger filters
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<ExpenseCategory | 'all'>('all');
  const [expandedExpenseId, setExpandedExpenseId] = useState<string | null>(null);
  const [transferView, setTransferView] = useState<'optimized' | 'raw'>('optimized');

  // Modals
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<ExpenseDTO | null>(null);
  const [expenseDraft, setExpenseDraft] = useState<Partial<ExpenseInputPayload> | null>(null);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [recurringOpen, setRecurringOpen] = useState(false);
  const [settleModal, setSettleModal] = useState<{
    open: boolean;
    fromUserId?: string;
    toUserId?: string;
    amountPaise?: number;
    tab?: 'record' | 'upi';
  }>({ open: false });

  // Confirmation dialogs
  const [deleteExpenseTarget, setDeleteExpenseTarget] = useState<{
    expense: ExpenseDTO;
    permanent: boolean;
  } | null>(null);
  const [deleteSettlementTarget, setDeleteSettlementTarget] = useState<SettlementDTO | null>(null);
  const [deleteRuleTarget, setDeleteRuleTarget] = useState<RecurringRuleDTO | null>(null);
  const [removeMemberTarget, setRemoveMemberTarget] = useState<{
    userId: string;
    name: string;
    isSelf: boolean;
  } | null>(null);
  const [deleteGroupOpen, setDeleteGroupOpen] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);

  // Member add form
  const [memberEmail, setMemberEmail] = useState('');
  const [memberError, setMemberError] = useState('');
  const [addingMember, setAddingMember] = useState(false);

  // Settings form
  const [settingsName, setSettingsName] = useState('');
  const [settingsDesc, setSettingsDesc] = useState('');
  const [settingsCurrency, setSettingsCurrency] = useState<CurrencyCode>('INR');
  const [settingsBudget, setSettingsBudget] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsError, setSettingsError] = useState('');

  const loadAll = useCallback(async () => {
    if (!groupId) return;
    try {
      const [detail, expList, trashList, setList, rules, logs, allGroups] = await Promise.all([
        fetchGroupDetail(groupId),
        fetchGroupExpenses(groupId),
        fetchGroupExpenses(groupId, { onlyTrash: true }),
        fetchGroupSettlements(groupId),
        fetchRecurringRules(groupId),
        fetchGroupActivity(groupId),
        fetchGroups(),
      ]);
      setGroup(detail);
      setExpenses(expList);
      setTrashedExpenses(trashList);
      setSettlements(setList);
      setRecurringRules(rules);
      setActivity(logs);
      setSidebarGroups(allGroups);
      setSettingsName(detail.name);
      setSettingsDesc(detail.description);
      setSettingsCurrency(detail.currency);
      setSettingsBudget(
        detail.monthlyBudgetPaise ? paiseToDecimalString(detail.monthlyBudgetPaise) : '',
      );
      setError('');
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not load group.'));
    } finally {
      setLoading(false);
    }
  }, [groupId]);

  useEffect(() => {
    if (!groupId) return;
    let active = true;

    Promise.all([
      fetchGroupDetail(groupId),
      fetchGroupExpenses(groupId),
      fetchGroupExpenses(groupId, { onlyTrash: true }),
      fetchGroupSettlements(groupId),
      fetchRecurringRules(groupId),
      fetchGroupActivity(groupId),
      fetchGroups(),
    ])
      .then(([detail, expList, trashList, setList, rules, logs, allGroups]) => {
        if (!active) return;
        setGroup(detail);
        setExpenses(expList);
        setTrashedExpenses(trashList);
        setSettlements(setList);
        setRecurringRules(rules);
        setActivity(logs);
        setSidebarGroups(allGroups);
        setSettingsName(detail.name);
        setSettingsDesc(detail.description);
        setSettingsCurrency(detail.currency);
        setSettingsBudget(
          detail.monthlyBudgetPaise ? paiseToDecimalString(detail.monthlyBudgetPaise) : '',
        );
        setTab('ledger');
        setLedgerView('active');
        setError('');
      })
      .catch((err) => {
        if (active) setError(extractErrorMessage(err, 'Could not load group.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [groupId]);

  const filteredExpenses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses.filter((exp) => {
      if (categoryFilter !== 'all' && exp.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        exp.description.toLowerCase().includes(q) ||
        exp.paidBy.name.toLowerCase().includes(q) ||
        exp.notes.toLowerCase().includes(q)
      );
    });
  }, [expenses, search, categoryFilter]);

  const shareUrl = useMemo(() => {
    if (!group?.shareEnabled || !group.shareToken) return null;
    return `${window.location.origin}/share/${group.shareToken}`;
  }, [group]);

  const copyText = async (value: string, label: string) => {
    await navigator.clipboard.writeText(value);
    showToast(`${label} copied`);
  };

  const openSettleForTransfer = (t: SettlementTransfer, mode: 'record' | 'upi') => {
    setSettleModal({
      open: true,
      fromUserId: t.fromUserId,
      toUserId: t.toUserId,
      amountPaise: t.amountPaise,
      tab: mode,
    });
  };

  const handleAddMember = async (event: FormEvent) => {
    event.preventDefault();
    if (!group) return;
    setMemberError('');
    setAddingMember(true);
    try {
      await addGroupMember(group.id, memberEmail.trim());
      setMemberEmail('');
      showToast('Member added');
      await loadAll();
    } catch (err) {
      setMemberError(extractErrorMessage(err, 'Could not add member.'));
    } finally {
      setAddingMember(false);
    }
  };

  const handleSaveSettings = async (event: FormEvent) => {
    event.preventDefault();
    if (!group) return;
    setSettingsError('');

    let monthlyBudgetPaise: number | null = null;
    const rawBudget = settingsBudget.trim();
    if (rawBudget) {
      const parsed = parseMoneyToPaise(rawBudget);
      if (parsed === null || parsed <= 0) {
        setSettingsError('Enter a valid monthly budget greater than zero, or leave blank.');
        return;
      }
      monthlyBudgetPaise = parsed;
    }

    setSavingSettings(true);
    try {
      await updateGroup(group.id, {
        name: settingsName.trim(),
        description: settingsDesc.trim(),
        currency: settingsCurrency,
        monthlyBudgetPaise,
      });
      showToast('Group settings updated');
      await loadAll();
    } catch (err) {
      setSettingsError(extractErrorMessage(err, 'Could not update group.'));
    } finally {
      setSavingSettings(false);
    }
  };

  const handleToggleArchive = async () => {
    if (!group) return;
    try {
      await updateGroup(group.id, { archived: !group.archived });
      showToast(group.archived ? 'Group restored' : 'Group archived');
      await loadAll();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  const handleShareChange = async (enabled: boolean, regenerate = false) => {
    if (!group) return;
    try {
      const updated = await updateGroupShare(group.id, { enabled, regenerate });
      setGroup(updated);
      showToast(
        enabled
          ? regenerate
            ? 'Share link regenerated'
            : 'Public statement link enabled'
          : 'Public statement link disabled',
      );
      await loadAll();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Could not update share link.'), 'error');
    }
  };

  const handleExportCsv = async () => {
    if (!group) return;
    if (isDemoRestricted) {
      openUpgradeModal('CSV ledger export');
      return;
    }
    try {
      await downloadGroupCsv(group.id, group.name);
      showToast('CSV ledger downloaded');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Could not export CSV.'), 'error');
    }
  };

  const myBalance = useMemo(
    () => group?.balances.find((b) => b.userId === user?.id)?.netBalancePaise ?? 0,
    [group, user],
  );

  const savedTransfersCount = group
    ? Math.max(0, group.rawTransfers.length - group.suggestedSettlements.length)
    : 0;

  const budgetPct = useMemo(() => {
    if (!group?.monthlyBudgetPaise) return null;
    return Math.round((group.currentMonthSpentPaise / group.monthlyBudgetPaise) * 1000) / 10;
  }, [group]);

  return (
    <AppShell
      groups={sidebarGroups.map((g) => ({ id: g.id, name: g.name }))}
      onOpenQuickAdd={group ? () => setQuickAddOpen(true) : undefined}
    >
      {loading ? (
        <div className="space-y-4">
          <div className="h-12 w-64 animate-pulse rounded-md bg-border/50" />
          <div className="h-64 animate-pulse rounded-lg border border-border bg-surface" />
        </div>
      ) : error || !group ? (
        <div className="rounded-lg border border-border bg-surface p-8 text-center">
          <p className="text-sm font-medium text-ink">Unable to open group</p>
          <p className="mt-1 text-xs text-muted">{error || 'Group not found.'}</p>
          <Link to="/groups" className="mt-4 inline-block text-xs font-medium text-ink underline">
            Back to groups
          </Link>
        </div>
      ) : (
        <>
          {/* Breadcrumb + Header */}
          <div className="flex items-center gap-1.5 text-xs text-muted">
            <Link to="/groups" className="hover:text-ink">
              Groups
            </Link>
            <ChevronRight className="h-3.5 w-3.5" />
            <span className="truncate text-ink">{group.name}</span>
          </div>

          <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl font-semibold tracking-tight text-ink">{group.name}</h1>
                <Badge>{group.currency}</Badge>
                {group.archived && <Badge>Archived</Badge>}
                {group.pendingSettlementCount > 0 && (
                  <Badge tone="negative">{group.pendingSettlementCount} pending confirmation</Badge>
                )}
              </div>
              {group.description && <p className="mt-1 text-sm text-muted">{group.description}</p>}
              <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-muted">
                <span>
                  Total spent:{' '}
                  <strong className="font-semibold text-ink tabular-nums">
                    {formatMoney(group.totalSpentPaise, group.currency)}
                  </strong>
                </span>
                <span>
                  Your balance:{' '}
                  <strong className={`font-semibold tabular-nums ${balanceToneClass(myBalance)}`}>
                    {formatSignedMoney(myBalance, group.currency)}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={() => copyText(group.inviteCode, 'Invite code')}
                  className="inline-flex cursor-pointer items-center gap-1 font-mono text-ink hover:underline"
                  title="Copy invite code"
                >
                  Code: {group.inviteCode}
                  <Copy className="h-3 w-3 text-muted" />
                </button>
              </div>

              {/* Monthly budget progress bar */}
              {group.monthlyBudgetPaise && budgetPct !== null && (
                <div className="mt-4 max-w-md">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-muted">Monthly budget</span>
                    <span
                      className={`font-medium tabular-nums ${
                        budgetPct > 100 ? 'text-negative' : 'text-ink'
                      }`}
                    >
                      {formatMoney(group.currentMonthSpentPaise, group.currency)} /{' '}
                      {formatMoney(group.monthlyBudgetPaise, group.currency)} ({budgetPct}%)
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-border">
                    <div
                      className={`h-full rounded-full transition-all ${
                        budgetPct > 100 ? 'bg-negative' : 'bg-accent'
                      }`}
                      style={{ width: `${Math.min(100, budgetPct)}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" onClick={handleExportCsv}>
                {isDemoRestricted ? (
                  <Lock className="h-3.5 w-3.5" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                CSV
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setSettleModal({ open: true, tab: 'record' })}
                disabled={group.members.length < 2}
              >
                Settle up
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  setEditingExpense(null);
                  setExpenseDraft(null);
                  setExpenseModalOpen(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                Add expense
              </Button>
            </div>
          </div>

          {/* Underline tabs */}
          <div className="mt-8 flex gap-5 overflow-x-auto border-b border-border">
            {(
              [
                ['ledger', `Ledger (${group.expenseCount})`],
                [
                  'balances',
                  group.pendingSettlementCount > 0
                    ? `Balances (${group.pendingSettlementCount})`
                    : 'Balances',
                ],
                ['recurring', `Recurring (${recurringRules.length})`],
                ['members', `Members (${group.members.length})`],
                ['activity', 'Activity'],
                ['settings', 'Settings'],
              ] as Array<[TabKey, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`cursor-pointer whitespace-nowrap border-b-2 pb-2.5 text-sm font-medium transition-colors ${
                  tab === key
                    ? 'border-ink text-ink'
                    : 'border-transparent text-muted hover:text-ink'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* TAB: LEDGER */}
          {tab === 'ledger' && (
            <div className="mt-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-md border border-border bg-surface p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setLedgerView('active')}
                      className={`cursor-pointer rounded px-2.5 py-1 font-medium transition-colors ${
                        ledgerView === 'active' ? 'bg-canvas text-ink' : 'text-muted hover:text-ink'
                      }`}
                    >
                      Active ({expenses.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setLedgerView('trash')}
                      className={`cursor-pointer rounded px-2.5 py-1 font-medium transition-colors ${
                        ledgerView === 'trash' ? 'bg-canvas text-ink' : 'text-muted hover:text-ink'
                      }`}
                    >
                      Trash ({trashedExpenses.length})
                    </button>
                  </div>

                  {ledgerView === 'active' && (
                    <>
                      <div className="relative">
                        <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted" />
                        <input
                          type="search"
                          placeholder="Search expenses..."
                          value={search}
                          onChange={(e) => setSearch(e.target.value)}
                          className="h-9 w-52 rounded-md border border-border bg-surface pr-3 pl-9 text-sm text-ink placeholder:text-muted/70 focus:border-ink focus:outline-none"
                        />
                      </div>
                      <select
                        value={categoryFilter}
                        onChange={(e) =>
                          setCategoryFilter(e.target.value as ExpenseCategory | 'all')
                        }
                        className="h-9 rounded-md border border-border bg-surface px-3 text-sm text-ink focus:border-ink focus:outline-none"
                      >
                        <option value="all">All categories</option>
                        {EXPENSE_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {EXPENSE_CATEGORY_LABELS[cat]}
                          </option>
                        ))}
                      </select>
                    </>
                  )}
                </div>
                {ledgerView === 'active' && (
                  <Button variant="ghost" size="sm" onClick={() => setQuickAddOpen(true)}>
                    Quick add (Ctrl+K)
                  </Button>
                )}
              </div>

              {ledgerView === 'trash' ? (
                trashedExpenses.length === 0 ? (
                  <EmptyState
                    title="Trash is empty"
                    description="Deleted expenses appear here so you can restore them anytime before removing them permanently."
                  />
                ) : (
                  <div className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
                    {trashedExpenses.map((exp) => (
                      <div
                        key={exp.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                      >
                        <div>
                          <p className="text-sm font-medium text-muted line-through">
                            {exp.description}
                          </p>
                          <p className="text-xs text-muted">
                            {exp.paidBy.name} paid · deleted{' '}
                            {exp.deletedAt ? formatRelativeTime(exp.deletedAt) : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="mr-1 text-sm text-muted tabular-nums">
                            {formatMoney(exp.amountPaise, exp.currency)}
                          </span>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={async () => {
                              try {
                                await restoreExpense(group.id, exp.id);
                                showToast(`Restored "${exp.description}"`);
                                await loadAll();
                              } catch (err) {
                                showToast(extractErrorMessage(err), 'error');
                              }
                            }}
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Restore
                          </Button>
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() =>
                              setDeleteExpenseTarget({ expense: exp, permanent: true })
                            }
                          >
                            Delete forever
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )
              ) : filteredExpenses.length === 0 ? (
                <EmptyState
                  title={expenses.length === 0 ? 'No expenses yet' : 'No matching expenses'}
                  description={
                    expenses.length === 0
                      ? 'Add your first shared expense or press Ctrl+K to type one naturally.'
                      : 'Clear your filters to see all entries.'
                  }
                  action={
                    expenses.length === 0 ? (
                      <Button
                        onClick={() => {
                          setEditingExpense(null);
                          setExpenseDraft(null);
                          setExpenseModalOpen(true);
                        }}
                      >
                        Add expense
                      </Button>
                    ) : undefined
                  }
                />
              ) : (
                <div className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
                  {filteredExpenses.map((expense) => {
                    const isExpanded = expandedExpenseId === expense.id;
                    const mySplit = expense.splits.find((s) => s.userId === user?.id);
                    const netForMe =
                      (expense.paidBy.id === user?.id ? expense.amountPaise : 0) -
                      (mySplit?.amountPaise ?? 0);

                    return (
                      <div key={expense.id}>
                        <button
                          type="button"
                          onClick={() => setExpandedExpenseId(isExpanded ? null : expense.id)}
                          className="flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-3.5 text-left transition-colors hover:bg-canvas/60"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="truncate text-sm font-medium text-ink">
                                {expense.description}
                              </span>
                              <Badge>{EXPENSE_CATEGORY_LABELS[expense.category]}</Badge>
                              {expense.commentCount > 0 && (
                                <span className="inline-flex items-center gap-1 text-[11px] text-muted tabular-nums">
                                  <MessageSquare className="h-3 w-3" />
                                  {expense.commentCount}
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-xs text-muted">
                              {expense.paidBy.id === user?.id ? 'You' : expense.paidBy.name} paid ·{' '}
                              {formatShortDate(expense.incurredAt)} · {expense.splitType} split (
                              {expense.splits.length})
                            </p>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="text-sm font-semibold text-ink tabular-nums">
                              {formatMoney(expense.amountPaise, expense.currency)}
                            </p>
                            <p className={`text-[11px] tabular-nums ${balanceToneClass(netForMe)}`}>
                              {netForMe === 0
                                ? 'No impact'
                                : netForMe > 0
                                  ? `You lent ${formatMoney(netForMe, expense.currency)}`
                                  : `You owe ${formatMoney(Math.abs(netForMe), expense.currency)}`}
                            </p>
                          </div>
                        </button>

                        {isExpanded && (
                          <div className="border-t border-border bg-canvas/50 px-5 py-4">
                            <div className="grid gap-4 sm:grid-cols-2">
                              <div>
                                <p className="text-[11px] font-medium uppercase tracking-wider text-muted">
                                  Split breakdown
                                </p>
                                <ul className="mt-2 space-y-1.5 text-xs">
                                  {expense.splits.map((s) => (
                                    <li
                                      key={s.userId}
                                      className="flex items-center justify-between text-ink"
                                    >
                                      <span>
                                        {s.name}
                                        {s.percentage !== undefined ? ` (${s.percentage}%)` : ''}
                                        {s.shares !== undefined
                                          ? ` (${s.shares} ${s.shares === 1 ? 'share' : 'shares'})`
                                          : ''}
                                      </span>
                                      <span className="font-medium tabular-nums">
                                        {formatMoney(s.amountPaise, expense.currency)}
                                      </span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                              <div className="flex flex-col justify-between gap-3">
                                {expense.notes && (
                                  <div>
                                    <p className="text-[11px] font-medium uppercase tracking-wider text-muted">
                                      Notes
                                    </p>
                                    <p className="mt-1 text-xs leading-5 text-ink">
                                      {expense.notes}
                                    </p>
                                  </div>
                                )}
                                <div className="flex justify-end gap-2">
                                  <Button
                                    variant="secondary"
                                    size="sm"
                                    onClick={() => {
                                      setEditingExpense(expense);
                                      setExpenseDraft(null);
                                      setExpenseModalOpen(true);
                                    }}
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                    Edit
                                  </Button>
                                  <Button
                                    variant="danger"
                                    size="sm"
                                    onClick={() =>
                                      setDeleteExpenseTarget({ expense, permanent: false })
                                    }
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                    Move to trash
                                  </Button>
                                </div>
                              </div>
                            </div>

                            {user && (
                              <ExpenseComments
                                groupId={group.id}
                                expenseId={expense.id}
                                currentUserId={user.id}
                                canModerate={group.myRole === 'owner'}
                                onCountChange={(delta) =>
                                  setExpenses((prev) =>
                                    prev.map((item) =>
                                      item.id === expense.id
                                        ? {
                                            ...item,
                                            commentCount: Math.max(0, item.commentCount + delta),
                                          }
                                        : item,
                                    ),
                                  )
                                }
                              />
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB: BALANCES & VERIFICATION */}
          {tab === 'balances' && (
            <div className="mt-6 space-y-6">
              <section className="rounded-lg border border-border bg-surface">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3.5">
                  <div>
                    <h2 className="text-sm font-semibold text-ink">Settlement plan</h2>
                    <p className="text-xs text-muted">
                      {savedTransfersCount > 0 ? (
                        <>
                          Simplified from{' '}
                          <span className="font-medium text-ink">
                            {group.rawTransfers.length} direct
                          </span>{' '}
                          to{' '}
                          <span className="font-medium text-positive">
                            {group.suggestedSettlements.length} optimal
                          </span>{' '}
                          {group.suggestedSettlements.length === 1 ? 'transfer' : 'transfers'} (
                          {savedTransfersCount} fewer).
                        </>
                      ) : (
                        'Minimum transfers computed with greedy cash-flow optimization.'
                      )}
                    </p>
                  </div>
                  <div className="inline-flex rounded-md border border-border bg-canvas p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setTransferView('optimized')}
                      className={`cursor-pointer rounded px-2.5 py-1 font-medium transition-colors ${
                        transferView === 'optimized'
                          ? 'bg-surface text-ink'
                          : 'text-muted hover:text-ink'
                      }`}
                    >
                      Optimized ({group.suggestedSettlements.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setTransferView('raw')}
                      className={`cursor-pointer rounded px-2.5 py-1 font-medium transition-colors ${
                        transferView === 'raw' ? 'bg-surface text-ink' : 'text-muted hover:text-ink'
                      }`}
                    >
                      Direct ({group.rawTransfers.length})
                    </button>
                  </div>
                </div>

                {(transferView === 'optimized' ? group.suggestedSettlements : group.rawTransfers)
                  .length === 0 ? (
                  <div className="px-5 py-8 text-center text-xs text-muted">
                    Everyone in this group is completely settled up.
                  </div>
                ) : (
                  <ul className="divide-y divide-border">
                    {(transferView === 'optimized'
                      ? group.suggestedSettlements
                      : group.rawTransfers
                    ).map((t, idx) => (
                      <li
                        key={`${t.fromUserId}-${t.toUserId}-${idx}`}
                        className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                      >
                        <div className="flex flex-wrap items-center gap-2 text-sm">
                          <span className="font-medium text-ink">{t.fromName}</span>
                          <span className="text-xs text-muted">pays</span>
                          <span className="font-medium text-ink">{t.toName}</span>
                          {t.toUpiId && <Badge>UPI ready</Badge>}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-ink tabular-nums">
                            {formatMoney(t.amountPaise, group.currency)}
                          </span>
                          {transferView === 'optimized' && t.toUserId === user?.id && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={async () => {
                                try {
                                  await sendPaymentReminder(group.id, t.fromUserId, t.amountPaise);
                                  showToast(`Reminder sent to ${t.fromName}`);
                                  await loadAll();
                                } catch (err) {
                                  showToast(extractErrorMessage(err), 'error');
                                }
                              }}
                            >
                              <BellRing className="h-3.5 w-3.5" />
                              Remind
                            </Button>
                          )}
                          {transferView === 'optimized' && group.currency === 'INR' && (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => openSettleForTransfer(t, 'upi')}
                            >
                              <QrCode className="h-3.5 w-3.5" />
                              UPI QR
                            </Button>
                          )}
                          {transferView === 'optimized' && (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => openSettleForTransfer(t, 'record')}
                            >
                              Settle
                            </Button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="overflow-hidden rounded-lg border border-border bg-surface">
                <div className="border-b border-border px-5 py-3.5">
                  <h2 className="text-sm font-semibold text-ink">Member breakdown</h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-border bg-canvas/60 text-[11px] font-medium uppercase tracking-wider text-muted">
                      <tr>
                        <th className="px-5 py-2.5">Member</th>
                        <th className="px-4 py-2.5 text-right">Paid</th>
                        <th className="px-4 py-2.5 text-right">Share</th>
                        <th className="px-4 py-2.5 text-right">Settled</th>
                        <th className="px-5 py-2.5 text-right">Net balance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {group.balances.map((b) => {
                        const settledNet = b.settledOutPaise - b.settledInPaise;
                        return (
                          <tr key={b.userId}>
                            <td className="px-5 py-3 font-medium text-ink">{b.name}</td>
                            <td className="px-4 py-3 text-right text-muted tabular-nums">
                              {formatMoney(b.paidPaise, group.currency)}
                            </td>
                            <td className="px-4 py-3 text-right text-muted tabular-nums">
                              {formatMoney(b.owedPaise, group.currency)}
                            </td>
                            <td className="px-4 py-3 text-right text-muted tabular-nums">
                              {formatSignedMoney(settledNet, group.currency)}
                            </td>
                            <td
                              className={`px-5 py-3 text-right font-semibold tabular-nums ${balanceToneClass(b.netBalancePaise)}`}
                            >
                              {formatSignedMoney(b.netBalancePaise, group.currency)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>

              <div className="grid gap-6 lg:grid-cols-2">
                <section className="rounded-lg border border-border bg-surface p-5">
                  <h2 className="text-sm font-semibold text-ink">Spending by category</h2>
                  {group.categoryBreakdown.length === 0 ? (
                    <p className="mt-4 text-xs text-muted">No expenses logged yet.</p>
                  ) : (
                    <div className="mt-4 space-y-3">
                      {group.categoryBreakdown.map((item) => (
                        <div key={item.category} className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="font-medium text-ink">
                              {EXPENSE_CATEGORY_LABELS[item.category]}{' '}
                              <span className="font-normal text-muted">({item.count})</span>
                            </span>
                            <span className="text-muted tabular-nums">
                              {formatMoney(item.amountPaise, group.currency)} · {item.percentage}%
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
                  )}
                </section>

                <section className="rounded-lg border border-border bg-surface">
                  <div className="border-b border-border px-5 py-3.5">
                    <h2 className="text-sm font-semibold text-ink">Payment history</h2>
                  </div>
                  {settlements.length === 0 ? (
                    <p className="px-5 py-6 text-xs text-muted">No payments recorded yet.</p>
                  ) : (
                    <ul className="divide-y divide-border">
                      {settlements.map((st) => {
                        const isReceiver = st.to.id === user?.id;
                        const isParticipant = st.from.id === user?.id || isReceiver;
                        return (
                          <li key={st.id} className="space-y-2 px-5 py-3 text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-medium text-ink">
                                    {st.from.name} → {st.to.name}
                                  </span>
                                  {st.status === 'pending' && (
                                    <Badge tone="negative">Pending</Badge>
                                  )}
                                  {st.status === 'confirmed' && (
                                    <Badge tone="positive">Confirmed</Badge>
                                  )}
                                  {st.status === 'cancelled' && <Badge>Cancelled</Badge>}
                                </div>
                                <p className="mt-0.5 text-muted">
                                  {formatShortDate(st.settledAt)}
                                  {st.reference ? ` · Ref: ${st.reference}` : ''}
                                  {st.note ? ` · ${st.note}` : ''}
                                </p>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`font-semibold tabular-nums ${
                                    st.status === 'confirmed'
                                      ? 'text-positive'
                                      : st.status === 'cancelled'
                                        ? 'text-muted line-through'
                                        : 'text-ink'
                                  }`}
                                >
                                  {formatMoney(st.amountPaise, st.currency)}
                                </span>
                                {st.status !== 'pending' && (
                                  <button
                                    type="button"
                                    onClick={() => setDeleteSettlementTarget(st)}
                                    className="cursor-pointer rounded p-1 text-muted hover:text-negative"
                                    aria-label="Remove settlement"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>

                            {st.status === 'pending' && isParticipant && (
                              <div className="flex flex-wrap gap-2">
                                {isReceiver && (
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    onClick={async () => {
                                      try {
                                        await confirmSettlement(group.id, st.id);
                                        showToast('Payment confirmed — balances updated');
                                        await loadAll();
                                      } catch (err) {
                                        showToast(extractErrorMessage(err), 'error');
                                      }
                                    }}
                                  >
                                    <Check className="h-3.5 w-3.5" />
                                    Confirm receipt
                                  </Button>
                                )}
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={async () => {
                                    try {
                                      await cancelSettlement(group.id, st.id);
                                      showToast('Pending payment cancelled');
                                      await loadAll();
                                    } catch (err) {
                                      showToast(extractErrorMessage(err), 'error');
                                    }
                                  }}
                                >
                                  <X className="h-3.5 w-3.5" />
                                  Cancel
                                </Button>
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              </div>
            </div>
          )}

          {/* TAB: RECURRING BILLS */}
          {tab === 'recurring' && (
            <div className="mt-6 space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-xs text-muted">
                  Schedule rent, Wi-Fi, utilities, or mess bills and post them in one click.
                </p>
                <Button
                  size="sm"
                  onClick={() => {
                    if (isDemoRestricted) {
                      openUpgradeModal('Recurring bill scheduling');
                      return;
                    }
                    setRecurringOpen(true);
                  }}
                >
                  {isDemoRestricted ? (
                    <Lock className="h-3.5 w-3.5" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  Schedule bill
                </Button>
              </div>

              {recurringRules.length === 0 ? (
                <EmptyState
                  title="No recurring bills"
                  description="Save repeated monthly bills once so you never re-enter splits by hand."
                  action={<Button onClick={() => setRecurringOpen(true)}>Schedule bill</Button>}
                />
              ) : (
                <div className="divide-y divide-border rounded-lg border border-border bg-surface">
                  {recurringRules.map((rule) => (
                    <div
                      key={rule.id}
                      className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium text-ink">{rule.description}</span>
                          <Badge>{rule.frequency}</Badge>
                          {!rule.active && <Badge tone="negative">Paused</Badge>}
                        </div>
                        <p className="mt-0.5 text-xs text-muted">
                          {rule.paidBy.name} pays · next due {formatShortDate(rule.nextDueDate)}
                          {rule.lastRunAt
                            ? ` · last posted ${formatShortDate(rule.lastRunAt)}`
                            : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="mr-1 text-sm font-semibold text-ink tabular-nums">
                          {formatMoney(rule.amountPaise, rule.currency)}
                        </span>
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={!rule.active}
                          onClick={async () => {
                            try {
                              await runRecurringRuleNow(group.id, rule.id);
                              showToast(`Posted "${rule.description}"`);
                              await loadAll();
                            } catch (err) {
                              showToast(extractErrorMessage(err), 'error');
                            }
                          }}
                        >
                          Post now
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          title={rule.active ? 'Pause' : 'Resume'}
                          onClick={async () => {
                            try {
                              await toggleRecurringRule(group.id, rule.id, !rule.active);
                              await loadAll();
                            } catch (err) {
                              showToast(extractErrorMessage(err), 'error');
                            }
                          }}
                        >
                          {rule.active ? (
                            <Pause className="h-3.5 w-3.5" />
                          ) : (
                            <Play className="h-3.5 w-3.5" />
                          )}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          title="Delete schedule"
                          onClick={() => setDeleteRuleTarget(rule)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB: MEMBERS */}
          {tab === 'members' && (
            <div className="mt-6 grid gap-6 lg:grid-cols-3">
              <div className="lg:col-span-2">
                <div className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
                  {group.members.map((member) => {
                    const balance =
                      group.balances.find((b) => b.userId === member.userId)?.netBalancePaise ?? 0;
                    const isSelf = member.userId === user?.id;
                    const canRemove =
                      (isSelf && (member.role !== 'owner' || group.members.length === 1)) ||
                      (group.myRole === 'owner' && !isSelf);

                    return (
                      <div
                        key={member.userId}
                        className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                      >
                        <div className="flex items-center gap-3">
                          <div className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-canvas text-xs font-medium text-ink">
                            {getInitials(member.name)}
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-medium text-ink">
                                {member.name}
                                {isSelf ? ' (you)' : ''}
                              </span>
                              <Badge>{member.role}</Badge>
                            </div>
                            <p className="text-xs text-muted">
                              {member.email}
                              {member.upiId ? ` · UPI: ${member.upiId}` : ''}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <span
                            className={`text-sm font-medium tabular-nums ${balanceToneClass(balance)}`}
                          >
                            {formatSignedMoney(balance, group.currency)}
                          </span>
                          {canRemove && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() =>
                                setRemoveMemberTarget({
                                  userId: member.userId,
                                  name: member.name,
                                  isSelf,
                                })
                              }
                            >
                              {isSelf ? 'Leave' : 'Remove'}
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-4">
                <form
                  onSubmit={handleAddMember}
                  className="space-y-3 rounded-lg border border-border bg-surface p-5"
                >
                  <h2 className="text-sm font-semibold text-ink">Add by email</h2>
                  <Input
                    id="member-email"
                    type="email"
                    placeholder="friend@example.com"
                    value={memberEmail}
                    onChange={(e) => setMemberEmail(e.target.value)}
                    required
                  />
                  {memberError && <p className="text-xs text-negative">{memberError}</p>}
                  <Button type="submit" size="sm" loading={addingMember} className="w-full">
                    Add member
                  </Button>
                </form>

                <div className="space-y-3 rounded-lg border border-border bg-surface p-5">
                  <h2 className="text-sm font-semibold text-ink">Invite code</h2>
                  <p className="text-xs text-muted">
                    Share this code with friends so they can join right after signing up.
                  </p>
                  <div className="flex items-center justify-between rounded-md border border-border bg-canvas px-3 py-2">
                    <span className="font-mono text-sm font-semibold tracking-wider text-ink">
                      {group.inviteCode}
                    </span>
                    <button
                      type="button"
                      onClick={() => copyText(group.inviteCode, 'Invite code')}
                      className="cursor-pointer text-muted hover:text-ink"
                      aria-label="Copy invite code"
                    >
                      <Copy className="h-4 w-4" />
                    </button>
                  </div>
                  {group.myRole === 'owner' && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={async () => {
                        if (isDemoRestricted) {
                          openUpgradeModal('Resetting invite codes');
                          return;
                        }
                        try {
                          await regenerateInviteCode(group.id);
                          showToast('Invite code reset');
                          await loadAll();
                        } catch (err) {
                          showToast(extractErrorMessage(err), 'error');
                        }
                      }}
                    >
                      {isDemoRestricted ? (
                        <Lock className="h-3.5 w-3.5" />
                      ) : (
                        <RefreshCw className="h-3.5 w-3.5" />
                      )}
                      Reset code
                    </Button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB: ACTIVITY */}
          {tab === 'activity' && (
            <div className="mt-6">
              {activity.length === 0 ? (
                <EmptyState
                  title="No activity yet"
                  description="Expenses, edits, comments, settlements, and member updates will appear here."
                />
              ) : (
                <ol className="divide-y divide-border rounded-lg border border-border bg-surface">
                  {activity.map((entry) => (
                    <li
                      key={entry.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm"
                    >
                      <span className="text-ink">{entry.summary}</span>
                      <div className="flex items-center gap-3 text-xs">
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
          )}

          {/* TAB: SETTINGS */}
          {tab === 'settings' && (
            <div className="mt-6 max-w-2xl space-y-6">
              <form
                onSubmit={handleSaveSettings}
                className="space-y-4 rounded-lg border border-border bg-surface p-6"
              >
                <h2 className="text-sm font-semibold text-ink">Group details & budget</h2>
                <Input
                  id="g-name"
                  label="Name"
                  value={settingsName}
                  onChange={(e) => setSettingsName(e.target.value)}
                  required
                />
                <Textarea
                  id="g-desc"
                  label="Description"
                  rows={2}
                  value={settingsDesc}
                  onChange={(e) => setSettingsDesc(e.target.value)}
                />
                <div className="grid gap-4 sm:grid-cols-2">
                  <Select
                    id="g-currency"
                    label="Currency"
                    value={settingsCurrency}
                    disabled={group.expenseCount > 0 || settlements.length > 0}
                    onChange={(e) => setSettingsCurrency(e.target.value as CurrencyCode)}
                    hint={
                      group.expenseCount > 0 || settlements.length > 0
                        ? 'Locked after transactions exist.'
                        : undefined
                    }
                  >
                    {CURRENCY_CODES.map((code) => (
                      <option key={code} value={code}>
                        {code}
                      </option>
                    ))}
                  </Select>
                  <Input
                    id="g-budget"
                    label={`Monthly budget (${group.currency}, optional)`}
                    placeholder="e.g. 45000"
                    inputMode="decimal"
                    className="tabular-nums"
                    value={settingsBudget}
                    onChange={(e) => setSettingsBudget(e.target.value)}
                    hint="Leave blank to hide the budget progress bar."
                  />
                </div>
                {settingsError && <p className="text-xs text-negative">{settingsError}</p>}
                <div className="flex justify-end">
                  <Button type="submit" loading={savingSettings}>
                    Save changes
                  </Button>
                </div>
              </form>

              <section className="space-y-3 rounded-lg border border-border bg-surface p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold text-ink">Read-only statement link</h2>
                    <p className="mt-0.5 text-xs text-muted">
                      Share a clean printable summary without requiring login. Emails and UPI IDs
                      are never exposed on public links.
                    </p>
                  </div>
                  {group.myRole === 'owner' && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        if (isDemoRestricted) {
                          openUpgradeModal('Public statement sharing');
                          return;
                        }
                        void handleShareChange(!group.shareEnabled);
                      }}
                    >
                      {isDemoRestricted && <Lock className="h-3.5 w-3.5" />}
                      {group.shareEnabled ? 'Disable link' : 'Enable link'}
                    </Button>
                  )}
                </div>

                {shareUrl ? (
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center gap-2 rounded-md border border-border bg-canvas px-3 py-2">
                      <span className="min-w-0 flex-1 truncate font-mono text-xs text-ink">
                        {shareUrl}
                      </span>
                      <button
                        type="button"
                        onClick={() => copyText(shareUrl, 'Statement link')}
                        className="cursor-pointer text-muted hover:text-ink"
                        aria-label="Copy link"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <a
                        href={shareUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-muted hover:text-ink"
                        aria-label="Open statement"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                    {group.myRole === 'owner' && (
                      <button
                        type="button"
                        onClick={() => handleShareChange(true, true)}
                        className="cursor-pointer text-xs text-muted underline underline-offset-2 hover:text-ink"
                      >
                        Regenerate link (revokes previous URL)
                      </button>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-muted">Public statement link is currently off.</p>
                )}
              </section>

              <section className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border bg-surface p-6">
                <div>
                  <h2 className="text-sm font-semibold text-ink">
                    {group.archived ? 'Restore group' : 'Archive group'}
                  </h2>
                  <p className="mt-0.5 text-xs text-muted">
                    {group.archived
                      ? 'Move this ledger back to your active groups list.'
                      : 'Hide completed trips from your overview without deleting history.'}
                  </p>
                </div>
                <Button variant="secondary" size="sm" onClick={handleToggleArchive}>
                  <Archive className="h-3.5 w-3.5" />
                  {group.archived ? 'Restore' : 'Archive'}
                </Button>
              </section>

              {group.myRole === 'owner' && (
                <section className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border bg-surface p-6">
                  <div>
                    <h2 className="text-sm font-semibold text-negative">Delete group</h2>
                    <p className="mt-0.5 text-xs text-muted">
                      Permanently deletes this group, expenses, comments, settlements, and
                      schedules.
                    </p>
                  </div>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => {
                      if (isDemoRestricted) {
                        openUpgradeModal('Deleting groups');
                        return;
                      }
                      setDeleteGroupOpen(true);
                    }}
                  >
                    {isDemoRestricted && <Lock className="h-3.5 w-3.5" />}
                    Delete group
                  </Button>
                </section>
              )}
            </div>
          )}
        </>
      )}

      {/* Modals */}
      {user && group && (
        <>
          <ExpenseModal
            open={expenseModalOpen}
            onClose={() => {
              setExpenseModalOpen(false);
              setEditingExpense(null);
              setExpenseDraft(null);
            }}
            groupId={group.id}
            currency={group.currency}
            members={group.members}
            currentUserId={user.id}
            editingExpense={editingExpense}
            initialDraft={expenseDraft}
            onSaved={() => {
              setExpenseModalOpen(false);
              setEditingExpense(null);
              setExpenseDraft(null);
              showToast(editingExpense ? 'Expense updated' : 'Expense added');
              void loadAll();
            }}
          />

          <QuickAddModal
            open={quickAddOpen}
            onClose={() => setQuickAddOpen(false)}
            groups={sidebarGroups}
            activeGroup={group}
            currentUserId={user.id}
            onAdded={() => {
              showToast('Expense added');
              void loadAll();
            }}
            onOpenFullForm={(_g, draft) => {
              setEditingExpense(null);
              setExpenseDraft(draft);
              setExpenseModalOpen(true);
            }}
          />

          <SettleUpModal
            open={settleModal.open}
            onClose={() => setSettleModal({ open: false })}
            groupId={group.id}
            groupName={group.name}
            currency={group.currency}
            members={group.members}
            initialFromUserId={settleModal.fromUserId}
            initialToUserId={settleModal.toUserId}
            initialAmountPaise={settleModal.amountPaise}
            initialTab={settleModal.tab}
            onSaved={(saved) => {
              setSettleModal({ open: false });
              showToast(
                saved.status === 'pending'
                  ? 'Payment reported — awaiting confirmation'
                  : 'Payment recorded',
              );
              void loadAll();
            }}
          />

          <RecurringRuleModal
            open={recurringOpen}
            onClose={() => setRecurringOpen(false)}
            groupId={group.id}
            currency={group.currency}
            members={group.members}
            currentUserId={user.id}
            onCreated={() => {
              setRecurringOpen(false);
              showToast('Recurring bill scheduled');
              void loadAll();
            }}
          />
        </>
      )}

      {/* Confirm dialogs */}
      <ConfirmDialog
        open={Boolean(deleteExpenseTarget)}
        onClose={() => setDeleteExpenseTarget(null)}
        title={deleteExpenseTarget?.permanent ? 'Delete permanently' : 'Move expense to trash'}
        description={
          deleteExpenseTarget?.permanent
            ? `Permanently delete "${deleteExpenseTarget.expense.description}"? This cannot be undone.`
            : `Move "${deleteExpenseTarget?.expense.description ?? ''}" to Trash? Balances update now, and you can restore it anytime.`
        }
        confirmLabel={deleteExpenseTarget?.permanent ? 'Delete forever' : 'Move to trash'}
        loading={actionBusy}
        onConfirm={async () => {
          if (!group || !deleteExpenseTarget) return;
          setActionBusy(true);
          try {
            await deleteExpense(
              group.id,
              deleteExpenseTarget.expense.id,
              deleteExpenseTarget.permanent,
            );
            const perm = deleteExpenseTarget.permanent;
            setDeleteExpenseTarget(null);
            showToast(perm ? 'Expense permanently deleted' : 'Moved to trash');
            await loadAll();
          } catch (err) {
            showToast(extractErrorMessage(err), 'error');
          } finally {
            setActionBusy(false);
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteSettlementTarget)}
        onClose={() => setDeleteSettlementTarget(null)}
        title="Remove payment entry"
        description="Removing a confirmed payment will restore the owed balance between these members."
        confirmLabel="Remove"
        loading={actionBusy}
        onConfirm={async () => {
          if (!group || !deleteSettlementTarget) return;
          setActionBusy(true);
          try {
            await deleteSettlement(group.id, deleteSettlementTarget.id);
            setDeleteSettlementTarget(null);
            showToast('Payment removed');
            await loadAll();
          } catch (err) {
            showToast(extractErrorMessage(err), 'error');
          } finally {
            setActionBusy(false);
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteRuleTarget)}
        onClose={() => setDeleteRuleTarget(null)}
        title="Delete recurring bill"
        description={`Stop scheduling "${deleteRuleTarget?.description ?? ''}"? Previously posted expenses stay intact.`}
        confirmLabel="Delete"
        loading={actionBusy}
        onConfirm={async () => {
          if (!group || !deleteRuleTarget) return;
          setActionBusy(true);
          try {
            await deleteRecurringRule(group.id, deleteRuleTarget.id);
            setDeleteRuleTarget(null);
            showToast('Schedule deleted');
            await loadAll();
          } catch (err) {
            showToast(extractErrorMessage(err), 'error');
          } finally {
            setActionBusy(false);
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(removeMemberTarget)}
        onClose={() => setRemoveMemberTarget(null)}
        title={removeMemberTarget?.isSelf ? 'Leave group' : 'Remove member'}
        description={
          removeMemberTarget?.isSelf
            ? 'Leave this group? You can only leave if your balance is settled.'
            : `Remove ${removeMemberTarget?.name ?? ''} from this group? Their balance must be settled first.`
        }
        confirmLabel={removeMemberTarget?.isSelf ? 'Leave' : 'Remove'}
        loading={actionBusy}
        onConfirm={async () => {
          if (!group || !removeMemberTarget) return;
          setActionBusy(true);
          try {
            await removeGroupMember(group.id, removeMemberTarget.userId);
            const wasSelf = removeMemberTarget.isSelf;
            setRemoveMemberTarget(null);
            if (wasSelf) {
              showToast('You left the group');
              navigate('/groups', { replace: true });
            } else {
              showToast('Member removed');
              await loadAll();
            }
          } catch (err) {
            showToast(extractErrorMessage(err), 'error');
            setRemoveMemberTarget(null);
          } finally {
            setActionBusy(false);
          }
        }}
      />

      <ConfirmDialog
        open={deleteGroupOpen}
        onClose={() => setDeleteGroupOpen(false)}
        title="Delete group"
        description={`Permanently delete "${group?.name ?? ''}" and all of its records? This cannot be undone.`}
        confirmLabel="Delete group"
        loading={actionBusy}
        onConfirm={async () => {
          if (!group) return;
          setActionBusy(true);
          try {
            await deleteGroup(group.id);
            showToast('Group deleted');
            navigate('/groups', { replace: true });
          } catch (err) {
            showToast(extractErrorMessage(err), 'error');
          } finally {
            setActionBusy(false);
          }
        }}
      />
    </AppShell>
  );
}
