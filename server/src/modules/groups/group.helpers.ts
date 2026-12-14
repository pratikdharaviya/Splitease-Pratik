import type {
  CategoryBreakdownItem,
  ExpenseCategory,
  ExpenseDTO,
  ExpenseUserRef,
  GroupDetail,
  GroupMember,
  GroupRole,
  GroupSummary,
  MemberBalance,
  SettlementDTO,
  SettlementStatus,
  SettlementTransfer,
} from '@spliteasy/shared';
import {
  computeCategoryBreakdown,
  computeGroupBalances,
  computeRawTransfers,
  optimizeSettlements,
} from '@spliteasy/shared';
import type { Types } from 'mongoose';
import { ExpenseModel } from '../../models/Expense.js';
import { GroupModel, type GroupDocument } from '../../models/Group.js';
import { SettlementModel } from '../../models/Settlement.js';
import { AppError } from '../../utils/AppError.js';

export interface PopulatedUser {
  _id: Types.ObjectId;
  name: string;
  email: string;
  upiId?: string;
}

export const ACTIVE_EXPENSE_FILTER = {
  $or: [{ deletedAt: null }, { deletedAt: { $exists: false } }],
};

export const CONFIRMED_SETTLEMENT_FILTER = {
  $or: [{ status: 'confirmed' as const }, { status: { $exists: false } }],
};

export function isPopulatedUser(value: unknown): value is PopulatedUser {
  return (
    typeof value === 'object' &&
    value !== null &&
    '_id' in value &&
    'name' in value &&
    'email' in value
  );
}

export function toUserRef(user: PopulatedUser): ExpenseUserRef {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
  };
}

export async function loadGroupForMember(
  groupId: Types.ObjectId,
  userId: string,
): Promise<{ group: GroupDocument; myRole: GroupRole }> {
  const group = await GroupModel.findById(groupId);
  if (!group) {
    throw new AppError('Group not found.', 404, 'GROUP_NOT_FOUND');
  }

  const membership = group.members.find((m) => String(m.user) === userId);
  if (!membership) {
    throw new AppError('You do not have access to this group.', 403, 'FORBIDDEN');
  }

  return { group, myRole: membership.role };
}

export interface ComputedGroupState {
  members: GroupMember[];
  memberMap: Map<string, GroupMember>;
  expenseCount: number;
  trashCount: number;
  pendingSettlementCount: number;
  totalSpentPaise: number;
  currentMonthSpentPaise: number;
  balances: MemberBalance[];
  suggestedSettlements: SettlementTransfer[];
  rawTransfers: SettlementTransfer[];
  categoryBreakdown: CategoryBreakdownItem[];
}

export async function computePersistedGroupState(
  groupId: Types.ObjectId,
): Promise<ComputedGroupState> {
  const group = await GroupModel.findById(groupId)
    .populate<{ members: Array<{ user: PopulatedUser; role: GroupRole; joinedAt: Date }> }>(
      'members.user',
      'name email upiId',
    )
    .lean();

  if (!group) {
    throw new AppError('Group not found.', 404, 'GROUP_NOT_FOUND');
  }

  const members: GroupMember[] = group.members
    .filter((m) => isPopulatedUser(m.user))
    .map((m) => ({
      userId: String(m.user._id),
      name: m.user.name,
      email: m.user.email,
      upiId: m.user.upiId ?? '',
      role: m.role,
      joinedAt: m.joinedAt.toISOString(),
    }));

  const memberMap = new Map(members.map((m) => [m.userId, m]));

  const [expenses, trashCount, confirmedSettlements, pendingSettlementCount] = await Promise.all([
    ExpenseModel.find({ groupId, ...ACTIVE_EXPENSE_FILTER })
      .select('paidBy amountPaise category splits incurredAt')
      .lean(),
    ExpenseModel.countDocuments({ groupId, deletedAt: { $ne: null } }),
    SettlementModel.find({ groupId, ...CONFIRMED_SETTLEMENT_FILTER })
      .select('fromUser toUser amountPaise')
      .lean(),
    SettlementModel.countDocuments({ groupId, status: 'pending' }),
  ]);

  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

  let totalSpentPaise = 0;
  let currentMonthSpentPaise = 0;
  for (const exp of expenses) {
    totalSpentPaise += exp.amountPaise;
    if (exp.incurredAt >= monthStart) {
      currentMonthSpentPaise += exp.amountPaise;
    }
  }

  const memberInputs = members.map((m) => ({
    userId: m.userId,
    name: m.name,
    email: m.email,
    upiId: m.upiId,
  }));

  const expenseInputs = expenses.map((e) => ({
    paidByUserId: String(e.paidBy),
    amountPaise: e.amountPaise,
    category: e.category as ExpenseCategory,
    splits: e.splits.map((s) => ({ userId: String(s.user), amountPaise: s.amountPaise })),
  }));

  const settlementInputs = confirmedSettlements.map((s) => ({
    fromUserId: String(s.fromUser),
    toUserId: String(s.toUser),
    amountPaise: s.amountPaise,
  }));

  const balances = computeGroupBalances(memberInputs, expenseInputs, settlementInputs);
  const suggestedSettlements = optimizeSettlements(balances);
  const rawTransfers = computeRawTransfers(memberInputs, expenseInputs, settlementInputs);
  const categoryBreakdown = computeCategoryBreakdown(
    expenseInputs.map((e) => ({ category: e.category, amountPaise: e.amountPaise })),
  );

  return {
    members,
    memberMap,
    expenseCount: expenses.length,
    trashCount,
    pendingSettlementCount,
    totalSpentPaise,
    currentMonthSpentPaise,
    balances,
    suggestedSettlements,
    rawTransfers,
    categoryBreakdown,
  };
}

export async function buildGroupDetail(
  groupId: Types.ObjectId,
  userId: string,
): Promise<GroupDetail> {
  const { group, myRole } = await loadGroupForMember(groupId, userId);
  const state = await computePersistedGroupState(groupId);

  return {
    id: String(group._id),
    name: group.name,
    description: group.description,
    currency: group.currency,
    inviteCode: group.inviteCode,
    archived: group.archived ?? false,
    monthlyBudgetPaise: group.monthlyBudgetPaise ?? null,
    currentMonthSpentPaise: state.currentMonthSpentPaise,
    shareEnabled: group.shareEnabled ?? false,
    shareToken: group.shareEnabled ? (group.shareToken ?? null) : null,
    createdBy: String(group.createdBy),
    myRole,
    members: state.members,
    expenseCount: state.expenseCount,
    trashCount: state.trashCount,
    pendingSettlementCount: state.pendingSettlementCount,
    totalSpentPaise: state.totalSpentPaise,
    balances: state.balances,
    suggestedSettlements: state.suggestedSettlements,
    rawTransfers: state.rawTransfers,
    categoryBreakdown: state.categoryBreakdown,
    createdAt: group.createdAt.toISOString(),
    updatedAt: group.updatedAt.toISOString(),
  };
}

export async function buildGroupSummaryForUser(
  group: {
    _id: Types.ObjectId;
    name: string;
    description: string;
    currency: GroupSummary['currency'];
    inviteCode: string;
    archived?: boolean;
    monthlyBudgetPaise?: number | null;
    updatedAt: Date;
  },
  userId: string,
): Promise<{
  summary: GroupSummary;
  suggestedSettlements: SettlementTransfer[];
  balances: MemberBalance[];
}> {
  const state = await computePersistedGroupState(group._id);
  const myBalance = state.balances.find((b) => b.userId === userId)?.netBalancePaise ?? 0;

  return {
    summary: {
      id: String(group._id),
      name: group.name,
      description: group.description,
      currency: group.currency,
      inviteCode: group.inviteCode,
      archived: group.archived ?? false,
      monthlyBudgetPaise: group.monthlyBudgetPaise ?? null,
      currentMonthSpentPaise: state.currentMonthSpentPaise,
      memberCount: state.members.length,
      expenseCount: state.expenseCount,
      totalSpentPaise: state.totalSpentPaise,
      myBalancePaise: myBalance,
      updatedAt: group.updatedAt.toISOString(),
    },
    suggestedSettlements: state.suggestedSettlements,
    balances: state.balances,
  };
}

export interface LeanExpensePopulated {
  _id: Types.ObjectId;
  groupId: Types.ObjectId;
  description: string;
  category: ExpenseDTO['category'];
  amountPaise: number;
  currency: ExpenseDTO['currency'];
  paidBy: PopulatedUser;
  splitType: ExpenseDTO['splitType'];
  splits: Array<{
    user: PopulatedUser;
    amountPaise: number;
    percentage?: number;
    shares?: number;
  }>;
  incurredAt: Date;
  notes: string;
  deletedAt?: Date | null;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export function mapExpenseDTO(
  expense: LeanExpensePopulated,
  options?: { groupName?: string; commentCount?: number },
): ExpenseDTO {
  return {
    id: String(expense._id),
    groupId: String(expense.groupId),
    ...(options?.groupName !== undefined ? { groupName: options.groupName } : {}),
    description: expense.description,
    category: expense.category,
    amountPaise: expense.amountPaise,
    currency: expense.currency,
    paidBy: toUserRef(expense.paidBy),
    splitType: expense.splitType,
    splits: expense.splits
      .filter((s) => isPopulatedUser(s.user))
      .map((s) => ({
        userId: String(s.user._id),
        name: s.user.name,
        amountPaise: s.amountPaise,
        ...(s.percentage !== undefined ? { percentage: s.percentage } : {}),
        ...(s.shares !== undefined ? { shares: s.shares } : {}),
      })),
    incurredAt: expense.incurredAt.toISOString(),
    notes: expense.notes,
    commentCount: options?.commentCount ?? 0,
    deletedAt: expense.deletedAt ? expense.deletedAt.toISOString() : null,
    createdBy: String(expense.createdBy),
    createdAt: expense.createdAt.toISOString(),
    updatedAt: expense.updatedAt.toISOString(),
  };
}

export interface LeanSettlementPopulated {
  _id: Types.ObjectId;
  groupId: Types.ObjectId;
  fromUser: PopulatedUser;
  toUser: PopulatedUser;
  amountPaise: number;
  currency: SettlementDTO['currency'];
  status?: SettlementStatus;
  reference?: string;
  note: string;
  settledAt: Date;
  confirmedAt?: Date | null;
  createdBy: Types.ObjectId;
  createdAt: Date;
}

export function mapSettlementDTO(settlement: LeanSettlementPopulated): SettlementDTO {
  return {
    id: String(settlement._id),
    groupId: String(settlement.groupId),
    from: toUserRef(settlement.fromUser),
    to: toUserRef(settlement.toUser),
    amountPaise: settlement.amountPaise,
    currency: settlement.currency,
    status: settlement.status ?? 'confirmed',
    reference: settlement.reference ?? '',
    note: settlement.note,
    settledAt: settlement.settledAt.toISOString(),
    confirmedAt: settlement.confirmedAt ? settlement.confirmedAt.toISOString() : null,
    createdBy: String(settlement.createdBy),
    createdAt: settlement.createdAt.toISOString(),
  };
}
