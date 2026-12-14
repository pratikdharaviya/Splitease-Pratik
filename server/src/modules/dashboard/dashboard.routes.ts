import type { ApiSuccess, DashboardSummary, PendingTransferItem } from '@spliteasy/shared';
import { Router, type Response } from 'express';
import { requireAuth, type AuthRequest } from '../../middleware/auth.js';
import { ExpenseModel } from '../../models/Expense.js';
import { GroupModel } from '../../models/Group.js';
import { NotificationModel } from '../../models/Notification.js';
import { SettlementModel } from '../../models/Settlement.js';
import { toObjectId } from '../../utils/objectId.js';
import {
  ACTIVE_EXPENSE_FILTER,
  buildGroupSummaryForUser,
  mapExpenseDTO,
  type LeanExpensePopulated,
  type PopulatedUser,
} from '../groups/group.helpers.js';

export const dashboardRouter = Router();

dashboardRouter.use(requireAuth);

dashboardRouter.get('/', async (req: AuthRequest, res: Response<ApiSuccess<DashboardSummary>>) => {
  const userId = req.user!.id;
  const userObjId = toObjectId(userId);
  const primaryCurrency = req.user!.defaultCurrency;

  const [groups, unreadNotificationsCount, pendingConfirmationsCount] = await Promise.all([
    GroupModel.find({
      'members.user': userObjId,
      $or: [{ archived: false }, { archived: { $exists: false } }],
    })
      .sort({ updatedAt: -1 })
      .lean(),
    NotificationModel.countDocuments({ recipient: userObjId, read: false }),
    SettlementModel.countDocuments({ toUser: userObjId, status: 'pending' }),
  ]);

  const groupNameMap = new Map(groups.map((g) => [String(g._id), g.name]));
  const groupIds = groups.map((g) => g._id);

  const [groupComputations, recentExpenseDocs, totalExpensesCount] = await Promise.all([
    Promise.all(groups.map((group) => buildGroupSummaryForUser(group, userId))),
    groupIds.length > 0
      ? ExpenseModel.find({ groupId: { $in: groupIds }, ...ACTIVE_EXPENSE_FILTER })
          .sort({ incurredAt: -1, createdAt: -1 })
          .limit(8)
          .populate<{ paidBy: PopulatedUser }>('paidBy', 'name email')
          .populate<{
            splits: Array<{ user: PopulatedUser; amountPaise: number; percentage?: number }>;
          }>('splits.user', 'name email')
          .lean()
      : Promise.resolve([]),
    groupIds.length > 0
      ? ExpenseModel.countDocuments({ groupId: { $in: groupIds }, ...ACTIVE_EXPENSE_FILTER })
      : Promise.resolve(0),
  ]);

  let owedToYouPaise = 0;
  let youOwePaise = 0;
  const pendingTransfers: PendingTransferItem[] = [];
  const currenciesSeen = new Set(groups.map((g) => g.currency));
  const hasMixedCurrencies = currenciesSeen.size > 1;

  for (const entry of groupComputations) {
    if (entry.summary.currency === primaryCurrency) {
      if (entry.summary.myBalancePaise > 0) {
        owedToYouPaise += entry.summary.myBalancePaise;
      } else if (entry.summary.myBalancePaise < 0) {
        youOwePaise += Math.abs(entry.summary.myBalancePaise);
      }
    }

    for (const transfer of entry.suggestedSettlements) {
      if (transfer.fromUserId === userId || transfer.toUserId === userId) {
        pendingTransfers.push({
          ...transfer,
          groupId: entry.summary.id,
          groupName: entry.summary.name,
          currency: entry.summary.currency,
        });
      }
    }
  }

  pendingTransfers.sort((a, b) => b.amountPaise - a.amountPaise);

  res.status(200).json({
    success: true,
    data: {
      currency: primaryCurrency,
      hasMixedCurrencies,
      netBalancePaise: owedToYouPaise - youOwePaise,
      owedToYouPaise,
      youOwePaise,
      activeGroupCount: groups.length,
      totalExpensesCount,
      unreadNotificationsCount,
      pendingConfirmationsCount,
      groups: groupComputations.map((entry) => entry.summary),
      recentExpenses: recentExpenseDocs.map((doc) =>
        mapExpenseDTO(doc as unknown as LeanExpensePopulated, {
          groupName: groupNameMap.get(String(doc.groupId)),
        }),
      ),
      pendingTransfers: pendingTransfers.slice(0, 8),
    },
  });
});
