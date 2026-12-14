import {
  computeCategoryBreakdown,
  type AnalyticsOverview,
  type ApiSuccess,
  type ExpenseCategory,
  type MonthlySpendPoint,
} from '@spliteasy/shared';
import { Router, type Response } from 'express';
import { requireAuth, type AuthRequest } from '../../middleware/auth.js';
import { ExpenseModel } from '../../models/Expense.js';
import { GroupModel } from '../../models/Group.js';
import { SettlementModel } from '../../models/Settlement.js';
import { toObjectId } from '../../utils/objectId.js';
import {
  ACTIVE_EXPENSE_FILTER,
  isPopulatedUser,
  type PopulatedUser,
} from '../groups/group.helpers.js';

export const analyticsRouter = Router();

function buildLastSixMonths(): Array<{ key: string; label: string }> {
  const months: Array<{ key: string; label: string }> = [];
  const now = new Date();
  for (let offset = 5; offset >= 0; offset -= 1) {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1));
    const key = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
    const label = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' }).format(
      date,
    );
    months.push({ key, label });
  }
  return months;
}

analyticsRouter.get(
  '/',
  requireAuth,
  async (req: AuthRequest, res: Response<ApiSuccess<AnalyticsOverview>>) => {
    const userId = req.user!.id;
    const currency = req.user!.defaultCurrency;

    const groups = await GroupModel.find({
      'members.user': toObjectId(userId),
      currency,
    })
      .select('_id name currency')
      .lean();

    const groupIds = groups.map((g) => g._id);
    const groupNameMap = new Map(groups.map((g) => [String(g._id), g.name]));

    const [expenses, pendingConfirmationsCount] = await Promise.all([
      groupIds.length > 0
        ? ExpenseModel.find({ groupId: { $in: groupIds }, ...ACTIVE_EXPENSE_FILTER })
            .populate<{ paidBy: PopulatedUser }>('paidBy', 'name email')
            .populate<{ splits: Array<{ user: PopulatedUser; amountPaise: number }> }>(
              'splits.user',
              'name email',
            )
            .lean()
        : Promise.resolve([]),
      SettlementModel.countDocuments({
        toUser: toObjectId(userId),
        status: 'pending',
      }),
    ]);

    const monthBuckets = buildLastSixMonths();
    const trendMap = new Map<string, MonthlySpendPoint>(
      monthBuckets.map((m) => [
        m.key,
        {
          month: m.key,
          label: m.label,
          totalSpentPaise: 0,
          myPaidPaise: 0,
          mySharePaise: 0,
        },
      ]),
    );

    let totalSpentPaise = 0;
    let myTotalPaidPaise = 0;
    let myTotalSharePaise = 0;

    const groupStats = new Map<string, { totalSpentPaise: number; expenseCount: number }>();
    const personStats = new Map<string, { name: string; paidPaise: number; sharePaise: number }>();

    for (const exp of expenses) {
      totalSpentPaise += exp.amountPaise;

      const gKey = String(exp.groupId);
      const gs = groupStats.get(gKey) ?? { totalSpentPaise: 0, expenseCount: 0 };
      gs.totalSpentPaise += exp.amountPaise;
      gs.expenseCount += 1;
      groupStats.set(gKey, gs);

      const monthKey = `${exp.incurredAt.getUTCFullYear()}-${String(exp.incurredAt.getUTCMonth() + 1).padStart(2, '0')}`;
      const bucket = trendMap.get(monthKey);
      if (bucket) {
        bucket.totalSpentPaise += exp.amountPaise;
      }

      if (isPopulatedUser(exp.paidBy)) {
        const pid = String(exp.paidBy._id);
        const ps = personStats.get(pid) ?? { name: exp.paidBy.name, paidPaise: 0, sharePaise: 0 };
        ps.paidPaise += exp.amountPaise;
        personStats.set(pid, ps);

        if (pid === userId) {
          myTotalPaidPaise += exp.amountPaise;
          if (bucket) bucket.myPaidPaise += exp.amountPaise;
        }
      }

      for (const s of exp.splits) {
        if (!isPopulatedUser(s.user)) continue;
        const sid = String(s.user._id);
        const ps = personStats.get(sid) ?? { name: s.user.name, paidPaise: 0, sharePaise: 0 };
        ps.sharePaise += s.amountPaise;
        personStats.set(sid, ps);

        if (sid === userId) {
          myTotalSharePaise += s.amountPaise;
          if (bucket) bucket.mySharePaise += s.amountPaise;
        }
      }
    }

    const categoryBreakdown = computeCategoryBreakdown(
      expenses.map((e) => ({
        category: e.category as ExpenseCategory,
        amountPaise: e.amountPaise,
      })),
    );

    const topGroups = [...groupStats.entries()]
      .map(([groupId, stats]) => ({
        groupId,
        name: groupNameMap.get(groupId) ?? 'Group',
        currency,
        totalSpentPaise: stats.totalSpentPaise,
        expenseCount: stats.expenseCount,
      }))
      .sort((a, b) => b.totalSpentPaise - a.totalSpentPaise);

    const topPayers = [...personStats.values()]
      .map((p) => ({ name: p.name, paidPaise: p.paidPaise, sharePaise: p.sharePaise }))
      .sort((a, b) => b.paidPaise - a.paidPaise)
      .slice(0, 6);

    res.status(200).json({
      success: true,
      data: {
        currency,
        totalSpentPaise,
        myTotalPaidPaise,
        myTotalSharePaise,
        averageExpensePaise:
          expenses.length > 0 ? Math.round(totalSpentPaise / expenses.length) : 0,
        expenseCount: expenses.length,
        pendingConfirmationsCount,
        monthlyTrend: monthBuckets.map((m) => trendMap.get(m.key)!),
        categoryBreakdown,
        topGroups,
        topPayers,
      },
    });
  },
);
