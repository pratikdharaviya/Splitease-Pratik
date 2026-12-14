import type { ApiSuccess, PublicGroupStatement } from '@spliteasy/shared';
import { Router, type Response } from 'express';
import { ExpenseModel } from '../../models/Expense.js';
import { GroupModel } from '../../models/Group.js';
import { AppError } from '../../utils/AppError.js';
import {
  ACTIVE_EXPENSE_FILTER,
  computePersistedGroupState,
  isPopulatedUser,
  type PopulatedUser,
} from '../groups/group.helpers.js';

export const publicRouter = Router();

/**
 * Unauthenticated read-only group statement.
 * Intentionally omits emails, UPI IDs, invite codes, and internal user IDs.
 */
publicRouter.get(
  '/statements/:token',
  async (req, res: Response<ApiSuccess<PublicGroupStatement>>) => {
    const token = String(req.params.token ?? '').trim();
    if (!/^[a-f0-9]{24,64}$/.test(token)) {
      throw new AppError('Statement link not found or expired.', 404, 'STATEMENT_NOT_FOUND');
    }

    const group = await GroupModel.findOne({ shareToken: token, shareEnabled: true }).lean();
    if (!group) {
      throw new AppError('Statement link not found or disabled.', 404, 'STATEMENT_NOT_FOUND');
    }

    const [state, recentDocs] = await Promise.all([
      computePersistedGroupState(group._id),
      ExpenseModel.find({ groupId: group._id, ...ACTIVE_EXPENSE_FILTER })
        .sort({ incurredAt: -1, createdAt: -1 })
        .limit(15)
        .populate<{ paidBy: PopulatedUser }>('paidBy', 'name email')
        .lean(),
    ]);

    res.status(200).json({
      success: true,
      data: {
        name: group.name,
        description: group.description,
        currency: group.currency,
        memberCount: state.members.length,
        expenseCount: state.expenseCount,
        totalSpentPaise: state.totalSpentPaise,
        balances: state.balances.map((b) => ({
          name: b.name,
          paidPaise: b.paidPaise,
          owedPaise: b.owedPaise,
          netBalancePaise: b.netBalancePaise,
        })),
        suggestedSettlements: state.suggestedSettlements.map((t) => ({
          fromName: t.fromName,
          toName: t.toName,
          amountPaise: t.amountPaise,
        })),
        rawTransferCount: state.rawTransfers.length,
        categoryBreakdown: state.categoryBreakdown,
        recentExpenses: recentDocs.map((e) => ({
          id: String(e._id),
          description: e.description,
          category: e.category,
          amountPaise: e.amountPaise,
          paidByName: isPopulatedUser(e.paidBy) ? e.paidBy.name : 'Member',
          incurredAt: e.incurredAt.toISOString(),
          splitCount: e.splits.length,
        })),
        generatedAt: new Date().toISOString(),
      },
    });
  },
);
