import {
  EXPENSE_CATEGORIES,
  RECURRING_FREQUENCIES,
  SPLIT_TYPES,
  computeSplits,
  type ApiSuccess,
  type ExpenseCategory,
  type ExpenseSplitInput,
  type RecurringFrequency,
  type RecurringRuleDTO,
  type SplitType,
} from '@spliteasy/shared';
import { Router, type Response } from 'express';
import { z } from 'zod';
import { requireAuth, type AuthRequest } from '../../middleware/auth.js';
import { assertNotDemoRestricted } from '../../middleware/demoGuard.js';
import { validateBody } from '../../middleware/validate.js';
import { ExpenseModel } from '../../models/Expense.js';
import { GroupModel } from '../../models/Group.js';
import { RecurringRuleModel } from '../../models/RecurringRule.js';
import { AppError } from '../../utils/AppError.js';
import { getObjectIdParam, toObjectId } from '../../utils/objectId.js';
import { logActivity } from '../activity/activity.service.js';
import {
  isPopulatedUser,
  loadGroupForMember,
  toUserRef,
  type PopulatedUser,
} from '../groups/group.helpers.js';

const splitSchema = z.object({
  userId: z.string().min(1),
  amountPaise: z.number().int().min(0).optional(),
  percentage: z.number().min(0).max(100).optional(),
  shares: z.number().int().min(0).max(1000).optional(),
});

const createRuleSchema = z.object({
  description: z.string().trim().min(1, 'Description is required.').max(120),
  category: z.enum(EXPENSE_CATEGORIES).default('rent'),
  amountPaise: z.number().int().positive('Amount must be greater than zero.'),
  paidByUserId: z.string().min(1),
  splitType: z.enum(SPLIT_TYPES).default('equal'),
  splits: z.array(splitSchema).min(1),
  frequency: z.enum(RECURRING_FREQUENCIES).default('monthly'),
  nextDueDate: z.string().datetime({ offset: true }).or(z.string().date()).optional(),
});

const patchRuleSchema = z.object({
  active: z.boolean().optional(),
  frequency: z.enum(RECURRING_FREQUENCIES).optional(),
});

function advanceDueDate(date: Date, frequency: RecurringFrequency): Date {
  const next = new Date(date);
  if (frequency === 'weekly') {
    next.setUTCDate(next.getUTCDate() + 7);
  } else if (frequency === 'monthly') {
    next.setUTCMonth(next.getUTCMonth() + 1);
  } else {
    next.setUTCFullYear(next.getUTCFullYear() + 1);
  }
  return next;
}

function mapRuleDTO(doc: {
  _id: unknown;
  groupId: unknown;
  description: string;
  category: ExpenseCategory;
  amountPaise: number;
  currency: RecurringRuleDTO['currency'];
  paidBy: PopulatedUser;
  splitType: SplitType;
  splits: Array<{
    user: PopulatedUser;
    amountPaise: number;
    percentage?: number;
    shares?: number;
  }>;
  frequency: RecurringFrequency;
  nextDueDate: Date;
  active: boolean;
  lastRunAt: Date | null;
  createdAt: Date;
}): RecurringRuleDTO {
  return {
    id: String(doc._id),
    groupId: String(doc.groupId),
    description: doc.description,
    category: doc.category,
    amountPaise: doc.amountPaise,
    currency: doc.currency,
    paidBy: toUserRef(doc.paidBy),
    splitType: doc.splitType,
    splits: doc.splits
      .filter((s) => isPopulatedUser(s.user))
      .map((s) => ({
        userId: String(s.user._id),
        name: s.user.name,
        amountPaise: s.amountPaise,
        ...(s.percentage !== undefined ? { percentage: s.percentage } : {}),
        ...(s.shares !== undefined ? { shares: s.shares } : {}),
      })),
    frequency: doc.frequency,
    nextDueDate: doc.nextDueDate.toISOString(),
    active: doc.active,
    lastRunAt: doc.lastRunAt ? doc.lastRunAt.toISOString() : null,
    createdAt: doc.createdAt.toISOString(),
  };
}

async function populateRule(id: unknown): Promise<RecurringRuleDTO> {
  const doc = await RecurringRuleModel.findById(id)
    .populate<{ paidBy: PopulatedUser }>('paidBy', 'name email')
    .populate<{ splits: Array<{ user: PopulatedUser; amountPaise: number; percentage?: number }> }>(
      'splits.user',
      'name email',
    )
    .lean();

  if (!doc) {
    throw new AppError('Recurring rule not found.', 404, 'RULE_NOT_FOUND');
  }
  return mapRuleDTO(doc);
}

export const recurringRouter = Router();

recurringRouter.get(
  '/groups/:groupId/recurring',
  requireAuth,
  async (req: AuthRequest, res: Response<ApiSuccess<RecurringRuleDTO[]>>) => {
    const groupId = getObjectIdParam(req, 'groupId');
    await loadGroupForMember(groupId, req.user!.id);

    const docs = await RecurringRuleModel.find({ groupId })
      .sort({ active: -1, nextDueDate: 1 })
      .populate<{ paidBy: PopulatedUser }>('paidBy', 'name email')
      .populate<{
        splits: Array<{
          user: PopulatedUser;
          amountPaise: number;
          percentage?: number;
          shares?: number;
        }>;
      }>('splits.user', 'name email')
      .lean();

    res.status(200).json({
      success: true,
      data: docs.map((doc) => mapRuleDTO(doc)),
    });
  },
);

recurringRouter.post(
  '/groups/:groupId/recurring',
  requireAuth,
  validateBody(createRuleSchema),
  async (req: AuthRequest, res: Response<ApiSuccess<RecurringRuleDTO>>) => {
    const groupId = getObjectIdParam(req, 'groupId');
    const userId = req.user!.id;
    const { group } = await loadGroupForMember(groupId, userId);
    assertNotDemoRestricted(req.user, 'Recurring billing');

    const payload = req.body as {
      description: string;
      category: ExpenseCategory;
      amountPaise: number;
      paidByUserId: string;
      splitType: SplitType;
      splits: ExpenseSplitInput[];
      frequency: RecurringFrequency;
      nextDueDate?: string;
    };

    const memberIds = new Set(group.members.map((m) => String(m.user)));
    if (!memberIds.has(payload.paidByUserId)) {
      throw new AppError('Payer must belong to this group.', 400, 'INVALID_MEMBER');
    }
    for (const s of payload.splits) {
      if (!memberIds.has(s.userId)) {
        throw new AppError('All participants must belong to this group.', 400, 'INVALID_MEMBER');
      }
    }

    const computed = computeSplits(payload.amountPaise, payload.splitType, payload.splits);
    if (!computed.ok) {
      throw new AppError(computed.error, 400, 'INVALID_SPLIT');
    }

    const dueDate = payload.nextDueDate ? new Date(payload.nextDueDate) : new Date();
    if (Number.isNaN(dueDate.getTime())) {
      throw new AppError('Invalid next due date.', 400, 'VALIDATION_ERROR');
    }

    const created = await RecurringRuleModel.create({
      groupId,
      description: payload.description,
      category: payload.category,
      amountPaise: payload.amountPaise,
      currency: group.currency,
      paidBy: toObjectId(payload.paidByUserId),
      splitType: payload.splitType,
      splits: computed.splits.map((s) => ({
        user: toObjectId(s.userId),
        amountPaise: s.amountPaise,
        ...(s.percentage !== undefined ? { percentage: s.percentage } : {}),
        ...(s.shares !== undefined ? { shares: s.shares } : {}),
      })),
      frequency: payload.frequency,
      nextDueDate: dueDate,
      active: true,
      createdBy: toObjectId(userId),
    });

    await logActivity({
      groupId,
      actorId: userId,
      actorName: req.user!.name,
      action: 'recurring_created',
      summary: `${req.user!.name} scheduled "${payload.description}" (${payload.frequency})`,
      amountPaise: payload.amountPaise,
      currency: group.currency,
    });

    res.status(201).json({
      success: true,
      data: await populateRule(created._id),
    });
  },
);

recurringRouter.patch(
  '/groups/:groupId/recurring/:ruleId',
  requireAuth,
  validateBody(patchRuleSchema),
  async (req: AuthRequest, res: Response<ApiSuccess<RecurringRuleDTO>>) => {
    const groupId = getObjectIdParam(req, 'groupId');
    const ruleId = getObjectIdParam(req, 'ruleId');
    await loadGroupForMember(groupId, req.user!.id);

    const rule = await RecurringRuleModel.findOne({ _id: ruleId, groupId });
    if (!rule) {
      throw new AppError('Recurring rule not found.', 404, 'RULE_NOT_FOUND');
    }

    const { active, frequency } = req.body as {
      active?: boolean;
      frequency?: RecurringFrequency;
    };

    if (active !== undefined) rule.active = active;
    if (frequency !== undefined) rule.frequency = frequency;
    await rule.save();

    res.status(200).json({
      success: true,
      data: await populateRule(rule._id),
    });
  },
);

recurringRouter.post(
  '/groups/:groupId/recurring/:ruleId/run',
  requireAuth,
  async (
    req: AuthRequest,
    res: Response<ApiSuccess<{ rule: RecurringRuleDTO; expenseId: string }>>,
  ) => {
    const groupId = getObjectIdParam(req, 'groupId');
    const ruleId = getObjectIdParam(req, 'ruleId');
    const userId = req.user!.id;
    const { group } = await loadGroupForMember(groupId, userId);
    assertNotDemoRestricted(req.user, 'Recurring billing');

    const rule = await RecurringRuleModel.findOne({ _id: ruleId, groupId });
    if (!rule) {
      throw new AppError('Recurring rule not found.', 404, 'RULE_NOT_FOUND');
    }

    const now = new Date();
    const expense = await ExpenseModel.create({
      groupId,
      description: rule.description,
      category: rule.category,
      amountPaise: rule.amountPaise,
      currency: group.currency,
      paidBy: rule.paidBy,
      splitType: rule.splitType,
      splits: rule.splits.map((s) => ({
        user: s.user,
        amountPaise: s.amountPaise,
        ...(s.percentage !== undefined ? { percentage: s.percentage } : {}),
        ...(s.shares !== undefined ? { shares: s.shares } : {}),
      })),
      incurredAt: now,
      notes: `Posted from ${rule.frequency} recurring bill`,
      createdBy: toObjectId(userId),
    });

    rule.lastRunAt = now;
    const baseDate = rule.nextDueDate > now ? rule.nextDueDate : now;
    rule.nextDueDate = advanceDueDate(baseDate, rule.frequency);
    await rule.save();
    await GroupModel.updateOne({ _id: groupId }, { $set: { updatedAt: now } });

    await logActivity({
      groupId,
      actorId: userId,
      actorName: req.user!.name,
      action: 'recurring_posted',
      summary: `${req.user!.name} posted recurring bill "${rule.description}"`,
      amountPaise: rule.amountPaise,
      currency: group.currency,
    });

    res.status(201).json({
      success: true,
      data: {
        rule: await populateRule(rule._id),
        expenseId: String(expense._id),
      },
    });
  },
);

recurringRouter.delete(
  '/groups/:groupId/recurring/:ruleId',
  requireAuth,
  async (req: AuthRequest, res: Response<ApiSuccess<{ deleted: true }>>) => {
    const groupId = getObjectIdParam(req, 'groupId');
    const ruleId = getObjectIdParam(req, 'ruleId');
    await loadGroupForMember(groupId, req.user!.id);

    const result = await RecurringRuleModel.deleteOne({ _id: ruleId, groupId });
    if (result.deletedCount === 0) {
      throw new AppError('Recurring rule not found.', 404, 'RULE_NOT_FOUND');
    }

    res.status(200).json({
      success: true,
      data: { deleted: true },
    });
  },
);
