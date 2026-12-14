export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP';

export const CURRENCY_CODES: readonly CurrencyCode[] = ['INR', 'USD', 'EUR', 'GBP'] as const;

export type SplitType = 'equal' | 'exact' | 'percentage' | 'shares';

export const SPLIT_TYPES: readonly SplitType[] = [
  'equal',
  'exact',
  'percentage',
  'shares',
] as const;

export type ExpenseCategory =
  'rent' | 'groceries' | 'utilities' | 'food' | 'travel' | 'household' | 'party' | 'other';

export const EXPENSE_CATEGORIES: readonly ExpenseCategory[] = [
  'rent',
  'groceries',
  'utilities',
  'food',
  'travel',
  'household',
  'party',
  'other',
] as const;

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  rent: 'Rent & stay',
  groceries: 'Groceries',
  utilities: 'Utilities',
  food: 'Food & dining',
  travel: 'Travel & commute',
  household: 'Household',
  party: 'Party & drinks',
  other: 'Other',
};

export interface QuickExpenseTemplate {
  label: string;
  description: string;
  category: ExpenseCategory;
}

export const QUICK_EXPENSE_TEMPLATES: readonly QuickExpenseTemplate[] = [
  { label: 'Dinner', description: 'Dinner', category: 'food' },
  { label: 'Snacks & Chai', description: 'Snacks & chai', category: 'food' },
  { label: 'Cab / Auto', description: 'Cab / auto ride', category: 'travel' },
  { label: 'Groceries', description: 'Groceries', category: 'groceries' },
  { label: 'Room Rent', description: 'Monthly rent', category: 'rent' },
  { label: 'Wi-Fi / Bill', description: 'Wi-Fi / utility bill', category: 'utilities' },
  { label: 'Movie', description: 'Movie tickets', category: 'party' },
  { label: 'Supplies', description: 'House supplies', category: 'household' },
] as const;

export interface UserSummary {
  id: string;
  name: string;
  email: string;
  defaultCurrency: CurrencyCode;
  upiId: string;
  isDemo: boolean;
  createdAt: string;
}

export interface PublicAppConfig {
  demoMode: boolean;
  demoEmail: string | null;
  contactEmail: string;
  contactUrl: string;
  limits: {
    maxGroups: number;
    maxExpensesPerGroup: number;
  };
}

export interface AuthResponse {
  token: string;
  user: UserSummary;
}

export type GroupRole = 'owner' | 'member';

export interface GroupMember {
  userId: string;
  name: string;
  email: string;
  upiId: string;
  role: GroupRole;
  joinedAt: string;
}

export interface GroupSummary {
  id: string;
  name: string;
  description: string;
  currency: CurrencyCode;
  inviteCode: string;
  archived: boolean;
  monthlyBudgetPaise: number | null;
  currentMonthSpentPaise: number;
  memberCount: number;
  expenseCount: number;
  totalSpentPaise: number;
  myBalancePaise: number;
  updatedAt: string;
}

export interface MemberBalance {
  userId: string;
  name: string;
  email: string;
  upiId: string;
  paidPaise: number;
  owedPaise: number;
  settledOutPaise: number;
  settledInPaise: number;
  /**
   * Positive: others owe this member.
   * Negative: this member owes others.
   * Zero: settled up.
   */
  netBalancePaise: number;
}

export interface SettlementTransfer {
  fromUserId: string;
  fromName: string;
  toUserId: string;
  toName: string;
  toUpiId?: string;
  amountPaise: number;
}

export interface CategoryBreakdownItem {
  category: ExpenseCategory;
  amountPaise: number;
  count: number;
  percentage: number;
}

export interface GroupDetail {
  id: string;
  name: string;
  description: string;
  currency: CurrencyCode;
  inviteCode: string;
  archived: boolean;
  monthlyBudgetPaise: number | null;
  currentMonthSpentPaise: number;
  shareEnabled: boolean;
  shareToken: string | null;
  createdBy: string;
  myRole: GroupRole;
  members: GroupMember[];
  expenseCount: number;
  trashCount: number;
  pendingSettlementCount: number;
  totalSpentPaise: number;
  balances: MemberBalance[];
  suggestedSettlements: SettlementTransfer[];
  rawTransfers: SettlementTransfer[];
  categoryBreakdown: CategoryBreakdownItem[];
  createdAt: string;
  updatedAt: string;
}

export interface ExpenseSplitInput {
  userId: string;
  /** Used when splitType is 'exact'. Integer minor units (paise/cents). */
  amountPaise?: number;
  /** Used when splitType is 'percentage'. Number between 0 and 100 (up to 2 decimals). */
  percentage?: number;
  /** Used when splitType is 'shares'. Positive weight/ratio integer (e.g., 1, 2, 3). */
  shares?: number;
}

export interface ExpenseSplit {
  userId: string;
  name: string;
  amountPaise: number;
  percentage?: number;
  shares?: number;
}

export interface ExpenseUserRef {
  id: string;
  name: string;
  email: string;
}

export interface ExpenseDTO {
  id: string;
  groupId: string;
  groupName?: string;
  description: string;
  category: ExpenseCategory;
  amountPaise: number;
  currency: CurrencyCode;
  paidBy: ExpenseUserRef;
  splitType: SplitType;
  splits: ExpenseSplit[];
  incurredAt: string;
  notes: string;
  commentCount: number;
  deletedAt: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExpenseCommentDTO {
  id: string;
  expenseId: string;
  groupId: string;
  author: ExpenseUserRef;
  body: string;
  createdAt: string;
}

export type SettlementStatus = 'confirmed' | 'pending' | 'cancelled';

export interface SettlementDTO {
  id: string;
  groupId: string;
  from: ExpenseUserRef;
  to: ExpenseUserRef;
  amountPaise: number;
  currency: CurrencyCode;
  status: SettlementStatus;
  reference: string;
  note: string;
  settledAt: string;
  confirmedAt: string | null;
  createdBy: string;
  createdAt: string;
}

export type RecurringFrequency = 'weekly' | 'monthly' | 'yearly';

export const RECURRING_FREQUENCIES: readonly RecurringFrequency[] = [
  'weekly',
  'monthly',
  'yearly',
] as const;

export interface RecurringRuleDTO {
  id: string;
  groupId: string;
  description: string;
  category: ExpenseCategory;
  amountPaise: number;
  currency: CurrencyCode;
  paidBy: ExpenseUserRef;
  splitType: SplitType;
  splits: ExpenseSplit[];
  frequency: RecurringFrequency;
  nextDueDate: string;
  active: boolean;
  lastRunAt: string | null;
  createdAt: string;
}

export type ActivityAction =
  | 'group_created'
  | 'group_archived'
  | 'group_restored'
  | 'member_joined'
  | 'member_added'
  | 'member_removed'
  | 'expense_added'
  | 'expense_updated'
  | 'expense_deleted'
  | 'expense_restored'
  | 'comment_added'
  | 'settlement_recorded'
  | 'settlement_reported'
  | 'settlement_confirmed'
  | 'settlement_cancelled'
  | 'settlement_deleted'
  | 'reminder_sent'
  | 'recurring_created'
  | 'recurring_posted'
  | 'share_updated';

export interface ActivityLogDTO {
  id: string;
  groupId: string;
  groupName?: string;
  actorName: string;
  action: ActivityAction;
  summary: string;
  amountPaise?: number;
  currency?: CurrencyCode;
  createdAt: string;
}

export type NotificationType =
  | 'group_invite'
  | 'expense_added'
  | 'comment_added'
  | 'payment_reported'
  | 'payment_confirmed'
  | 'payment_cancelled'
  | 'payment_reminder';

export interface NotificationDTO {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  groupId?: string;
  groupName?: string;
  read: boolean;
  createdAt: string;
}

export interface FriendGroupBreakdown {
  groupId: string;
  groupName: string;
  currency: CurrencyCode;
  netBalancePaise: number;
}

export interface FriendBalanceDTO {
  userId: string;
  name: string;
  email: string;
  upiId: string;
  sharedGroupsCount: number;
  netBalancePaise: number;
  currency: CurrencyCode;
  hasMixedCurrencies: boolean;
  groups: FriendGroupBreakdown[];
}

export interface MonthlySpendPoint {
  month: string; // e.g., '2026-12'
  label: string; // e.g., 'Dec'
  totalSpentPaise: number;
  myPaidPaise: number;
  mySharePaise: number;
}

export interface GroupSpendLeaderboardItem {
  groupId: string;
  name: string;
  currency: CurrencyCode;
  totalSpentPaise: number;
  expenseCount: number;
}

export interface AnalyticsOverview {
  currency: CurrencyCode;
  totalSpentPaise: number;
  myTotalPaidPaise: number;
  myTotalSharePaise: number;
  averageExpensePaise: number;
  expenseCount: number;
  pendingConfirmationsCount: number;
  monthlyTrend: MonthlySpendPoint[];
  categoryBreakdown: CategoryBreakdownItem[];
  topGroups: GroupSpendLeaderboardItem[];
  topPayers: Array<{ name: string; paidPaise: number; sharePaise: number }>;
}

export interface PublicGroupStatement {
  name: string;
  description: string;
  currency: CurrencyCode;
  memberCount: number;
  expenseCount: number;
  totalSpentPaise: number;
  balances: Array<{
    name: string;
    paidPaise: number;
    owedPaise: number;
    netBalancePaise: number;
  }>;
  suggestedSettlements: Array<{
    fromName: string;
    toName: string;
    amountPaise: number;
  }>;
  rawTransferCount: number;
  categoryBreakdown: CategoryBreakdownItem[];
  recentExpenses: Array<{
    id: string;
    description: string;
    category: ExpenseCategory;
    amountPaise: number;
    paidByName: string;
    incurredAt: string;
    splitCount: number;
  }>;
  generatedAt: string;
}

export interface PendingTransferItem extends SettlementTransfer {
  groupId: string;
  groupName: string;
  currency: CurrencyCode;
}

export interface DashboardSummary {
  currency: CurrencyCode;
  hasMixedCurrencies: boolean;
  netBalancePaise: number;
  owedToYouPaise: number;
  youOwePaise: number;
  activeGroupCount: number;
  totalExpensesCount: number;
  unreadNotificationsCount: number;
  pendingConfirmationsCount: number;
  groups: GroupSummary[];
  recentExpenses: ExpenseDTO[];
  pendingTransfers: PendingTransferItem[];
}
