import {
  EXPENSE_CATEGORIES,
  SPLIT_TYPES,
  computeSplits,
  type ApiSuccess,
  type ExpenseCategory,
  type ExpenseCommentDTO,
  type ExpenseDTO,
  type ExpenseSplitInput,
  type SplitType,
} from '@spliteasy/shared';
import { Router, type Response } from 'express';
import type { Types } from 'mongoose';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { requireAuth, type AuthRequest } from '../../middleware/auth.js';
import { assertNotDemoRestricted, isDemoRestricted } from '../../middleware/demoGuard.js';
import { validateBody } from '../../middleware/validate.js';
import { ExpenseCommentModel } from '../../models/ExpenseComment.js';
import { ExpenseModel } from '../../models/Expense.js';
import { GroupModel } from '../../models/Group.js';
import { AppError } from '../../utils/AppError.js';
import { getObjectIdParam, toObjectId } from '../../utils/objectId.js';
import { logActivity } from '../activity/activity.service.js';
import {
  ACTIVE_EXPENSE_FILTER,
  isPopulatedUser,
  loadGroupForMember,
  mapExpenseDTO,
  toUserRef,
  type LeanExpensePopulated,
  type PopulatedUser,
} from '../groups/group.helpers.js';
import { createNotifications } from '../notifications/notification.service.js';

const splitInputSchema = z.object({
  userId: z.string().min(1),
  amountPaise: z.number().int().min(0).optional(),
  percentage: z.number().min(0).max(100).optional(),
  shares: z.number().int().min(0).max(1000).optional(),
});

const expensePayloadSchema = z.object({
  description: z.string().trim().min(1, 'Description is required.').max(120),
  category: z.enum(EXPENSE_CATEGORIES).default('other'),
  amountPaise: z
    .number()
    .int('Amount must be stored in whole paise/cents.')
    .positive('Amount must be greater than zero.')
    .max(100_000_000_00, 'Amount is too large.'),
  paidByUserId: z.string().min(1, 'Select who paid.'),
  splitType: z.enum(SPLIT_TYPES).default('equal'),
  splits: z.array(splitInputSchema).min(1, 'Select at least one participant.'),
  incurredAt: z.string().datetime({ offset: true }).or(z.string().date()).optional(),
  notes: z.string().trim().max(500).optional(),
});

const commentSchema = z.object({
  body: z.string().trim().min(1, 'Comment cannot be empty.').max(500),
});

interface ExpensePayload {
  description: string;
  category: ExpenseCategory;
  amountPaise: number;
  paidByUserId: string;
  splitType: SplitType;
  splits: ExpenseSplitInput[];
  incurredAt?: string;
  notes?: string;
}

function parseExpenseDate(value?: string): Date {
  if (!value) return new Date();
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new AppError('Invalid expense date.', 400, 'VALIDATION_ERROR');
  }
  return parsed;
}

async function populateAndMapExpense(
  expenseId: Types.ObjectId,
  groupName?: string,
): Promise<ExpenseDTO> {
  const [doc, commentCount] = await Promise.all([
    ExpenseModel.findById(expenseId)
      .populate<{ paidBy: PopulatedUser }>('paidBy', 'name email')
      .populate<{
        splits: Array<{
          user: PopulatedUser;
          amountPaise: number;
          percentage?: number;
          shares?: number;
        }>;
      }>('splits.user', 'name email')
      .lean(),
    ExpenseCommentModel.countDocuments({ expenseId }),
  ]);

  if (!doc) {
    throw new AppError('Expense not found.', 404, 'EXPENSE_NOT_FOUND');
  }

  return mapExpenseDTO(doc as unknown as LeanExpensePopulated, { groupName, commentCount });
}

export const expensesRouter = Router();

expensesRouter.get(
  '/groups/:groupId/expenses',
  requireAuth,
  async (req: AuthRequest, res: Response<ApiSuccess<ExpenseDTO[]>>) => {
    const groupId = getObjectIdParam(req, 'groupId');
    const { group } = await loadGroupForMember(groupId, req.user!.id);

    const onlyTrash = req.query.onlyTrash === 'true';
    const filter: Record<string, unknown> = onlyTrash
      ? { groupId, deletedAt: { $ne: null } }
      : { groupId, ...ACTIVE_EXPENSE_FILTER };

    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    if (category && (EXPENSE_CATEGORIES as readonly string[]).includes(category)) {
      filter.category = category;
    }

    const paidBy = typeof req.query.paidBy === 'string' ? req.query.paidBy : undefined;
    if (paidBy) {
      filter.paidBy = toObjectId(paidBy, 'paidBy');
    }

    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.description = { $regex: escaped, $options: 'i' };
    }

    const docs = await ExpenseModel.find(filter)
      .sort(onlyTrash ? { deletedAt: -1 } : { incurredAt: -1, createdAt: -1 })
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

    const expenseIds = docs.map((d) => d._id);
    const commentAgg =
      expenseIds.length > 0
        ? await ExpenseCommentModel.aggregate<{ _id: unknown; count: number }>([
            { $match: { expenseId: { $in: expenseIds } } },
            { $group: { _id: '$expenseId', count: { $sum: 1 } } },
          ])
        : [];
    const commentCounts = new Map(commentAgg.map((row) => [String(row._id), row.count]));

    res.status(200).json({
      success: true,
      data: docs.map((doc) =>
        mapExpenseDTO(doc as unknown as LeanExpensePopulated, {
          groupName: group.name,
          commentCount: commentCounts.get(String(doc._id)) ?? 0,
        }),
      ),
    });
  },
);

expensesRouter.post(
  '/groups/:groupId/expenses',
  requireAuth,
  validateBody(expensePayloadSchema),
  async (req: AuthRequest, res: Response<ApiSuccess<ExpenseDTO>>) => {
    const groupId = getObjectIdParam(req, 'groupId');
    const userId = req.user!.id;
    const { group } = await loadGroupForMember(groupId, userId);

    if (isDemoRestricted(req.user)) {
      const currentCount = await ExpenseModel.countDocuments({
        groupId,
        ...ACTIVE_EXPENSE_FILTER,
      });
      if (currentCount >= env.DEMO_MAX_EXPENSES_PER_GROUP) {
        throw new AppError(
          `Demo preview is limited to ${env.DEMO_MAX_EXPENSES_PER_GROUP} expenses per group. Contact us for full production access.`,
          403,
          'DEMO_LIMIT_REACHED',
        );
      }
    }

    const payload = req.body as ExpensePayload;
    const memberIds = new Set(group.members.map((m) => String(m.user)));

    if (!memberIds.has(payload.paidByUserId)) {
      throw new AppError('Payer must be a member of this group.', 400, 'INVALID_MEMBER');
    }

    for (const s of payload.splits) {
      if (!memberIds.has(s.userId)) {
        throw new AppError(
          'All split participants must be members of this group.',
          400,
          'INVALID_MEMBER',
        );
      }
    }

    const computed = computeSplits(payload.amountPaise, payload.splitType, payload.splits);
    if (!computed.ok) {
      throw new AppError(computed.error, 400, 'INVALID_SPLIT');
    }

    const created = await ExpenseModel.create({
      groupId,
      description: payload.description,
      category: payload.category,
      amountPaise: payload.amountPaise,
      currency: group.currency,
      paidBy: toObjectId(payload.paidByUserId, 'paidByUserId'),
      splitType: payload.splitType,
      splits: computed.splits.map((s) => ({
        user: toObjectId(s.userId, 'split userId'),
        amountPaise: s.amountPaise,
        ...(s.percentage !== undefined ? { percentage: s.percentage } : {}),
        ...(s.shares !== undefined ? { shares: s.shares } : {}),
      })),
      incurredAt: parseExpenseDate(payload.incurredAt),
      notes: payload.notes ?? '',
      deletedAt: null,
      createdBy: toObjectId(userId),
    });

    await GroupModel.updateOne({ _id: groupId }, { $set: { updatedAt: new Date() } });

    await logActivity({
      groupId,
      actorId: userId,
      actorName: req.user!.name,
      action: 'expense_added',
      summary: `${req.user!.name} added "${payload.description}"`,
      amountPaise: payload.amountPaise,
      currency: group.currency,
    });

    await createNotifications({
      recipientIds: computed.splits.map((s) => s.userId),
      excludeUserId: userId,
      type: 'expense_added',
      title: `New expense · ${group.name}`,
      message: `${req.user!.name} added "${payload.description}" (${(payload.amountPaise / 100).toFixed(2)} ${group.currency}).`,
      groupId,
    });

    const dto = await populateAndMapExpense(created._id, group.name);
    res.status(201).json({
      success: true,
      data: dto,
    });
  },
);

expensesRouter.patch(
  '/groups/:groupId/expenses/:expenseId',
  requireAuth,
  validateBody(expensePayloadSchema),
  async (req: AuthRequest, res: Response<ApiSuccess<ExpenseDTO>>) => {
    const groupId = getObjectIdParam(req, 'groupId');
    const expenseId = getObjectIdParam(req, 'expenseId');
    const { group } = await loadGroupForMember(groupId, req.user!.id);

    const existing = await ExpenseModel.findOne({
      _id: expenseId,
      groupId,
      ...ACTIVE_EXPENSE_FILTER,
    });
    if (!existing) {
      throw new AppError('Expense not found in this group.', 404, 'EXPENSE_NOT_FOUND');
    }

    const payload = req.body as ExpensePayload;
    const memberIds = new Set(group.members.map((m) => String(m.user)));

    if (!memberIds.has(payload.paidByUserId)) {
      throw new AppError('Payer must be a member of this group.', 400, 'INVALID_MEMBER');
    }

    for (const s of payload.splits) {
      if (!memberIds.has(s.userId)) {
        throw new AppError(
          'All split participants must be members of this group.',
          400,
          'INVALID_MEMBER',
        );
      }
    }

    const computed = computeSplits(payload.amountPaise, payload.splitType, payload.splits);
    if (!computed.ok) {
      throw new AppError(computed.error, 400, 'INVALID_SPLIT');
    }

    const previousAmount = existing.amountPaise;
    existing.description = payload.description;
    existing.category = payload.category;
    existing.amountPaise = payload.amountPaise;
    existing.paidBy = toObjectId(payload.paidByUserId, 'paidByUserId');
    existing.splitType = payload.splitType;
    existing.splits = computed.splits.map((s) => ({
      user: toObjectId(s.userId, 'split userId'),
      amountPaise: s.amountPaise,
      ...(s.percentage !== undefined ? { percentage: s.percentage } : {}),
      ...(s.shares !== undefined ? { shares: s.shares } : {}),
    }));
    existing.incurredAt = payload.incurredAt
      ? parseExpenseDate(payload.incurredAt)
      : existing.incurredAt;
    existing.notes = payload.notes ?? '';

    await existing.save();
    await GroupModel.updateOne({ _id: groupId }, { $set: { updatedAt: new Date() } });

    await logActivity({
      groupId,
      actorId: req.user!.id,
      actorName: req.user!.name,
      action: 'expense_updated',
      summary:
        previousAmount !== payload.amountPaise
          ? `${req.user!.name} updated "${payload.description}" (from ${(previousAmount / 100).toFixed(2)} to ${(payload.amountPaise / 100).toFixed(2)})`
          : `${req.user!.name} updated "${payload.description}"`,
      amountPaise: payload.amountPaise,
      currency: group.currency,
    });

    const dto = await populateAndMapExpense(existing._id, group.name);
    res.status(200).json({
      success: true,
      data: dto,
    });
  },
);

expensesRouter.delete(
  '/groups/:groupId/expenses/:expenseId',
  requireAuth,
  async (req: AuthRequest, res: Response<ApiSuccess<{ deleted: true; permanent: boolean }>>) => {
    const groupId = getObjectIdParam(req, 'groupId');
    const expenseId = getObjectIdParam(req, 'expenseId');
    const permanent = req.query.permanent === 'true';
    const { group } = await loadGroupForMember(groupId, req.user!.id);

    if (permanent) {
      assertNotDemoRestricted(req.user, 'Permanent deletion');
      const deleted = await ExpenseModel.findOneAndDelete({ _id: expenseId, groupId });
      if (!deleted) {
        throw new AppError('Expense not found in this group.', 404, 'EXPENSE_NOT_FOUND');
      }
      await ExpenseCommentModel.deleteMany({ expenseId });
      await GroupModel.updateOne({ _id: groupId }, { $set: { updatedAt: new Date() } });
      res.status(200).json({ success: true, data: { deleted: true, permanent: true } });
      return;
    }

    const existing = await ExpenseModel.findOneAndUpdate(
      { _id: expenseId, groupId, ...ACTIVE_EXPENSE_FILTER },
      { $set: { deletedAt: new Date(), deletedBy: toObjectId(req.user!.id) } },
      { returnDocument: 'after' },
    );

    if (!existing) {
      throw new AppError('Expense not found in this group.', 404, 'EXPENSE_NOT_FOUND');
    }

    await GroupModel.updateOne({ _id: groupId }, { $set: { updatedAt: new Date() } });

    await logActivity({
      groupId,
      actorId: req.user!.id,
      actorName: req.user!.name,
      action: 'expense_deleted',
      summary: `${req.user!.name} moved "${existing.description}" to trash`,
      amountPaise: existing.amountPaise,
      currency: group.currency,
    });

    res.status(200).json({
      success: true,
      data: { deleted: true, permanent: false },
    });
  },
);

expensesRouter.post(
  '/groups/:groupId/expenses/:expenseId/restore',
  requireAuth,
  async (req: AuthRequest, res: Response<ApiSuccess<ExpenseDTO>>) => {
    const groupId = getObjectIdParam(req, 'groupId');
    const expenseId = getObjectIdParam(req, 'expenseId');
    const { group } = await loadGroupForMember(groupId, req.user!.id);

    const restored = await ExpenseModel.findOneAndUpdate(
      { _id: expenseId, groupId, deletedAt: { $ne: null } },
      { $set: { deletedAt: null, deletedBy: null } },
      { returnDocument: 'after' },
    );

    if (!restored) {
      throw new AppError('Trashed expense not found.', 404, 'EXPENSE_NOT_FOUND');
    }

    await GroupModel.updateOne({ _id: groupId }, { $set: { updatedAt: new Date() } });

    await logActivity({
      groupId,
      actorId: req.user!.id,
      actorName: req.user!.name,
      action: 'expense_restored',
      summary: `${req.user!.name} restored "${restored.description}"`,
      amountPaise: restored.amountPaise,
      currency: group.currency,
    });

    res.status(200).json({
      success: true,
      data: await populateAndMapExpense(restored._id, group.name),
    });
  },
);

// Expense comments
expensesRouter.get(
  '/groups/:groupId/expenses/:expenseId/comments',
  requireAuth,
  async (req: AuthRequest, res: Response<ApiSuccess<ExpenseCommentDTO[]>>) => {
    const groupId = getObjectIdParam(req, 'groupId');
    const expenseId = getObjectIdParam(req, 'expenseId');
    await loadGroupForMember(groupId, req.user!.id);

    const docs = await ExpenseCommentModel.find({ groupId, expenseId })
      .sort({ createdAt: 1 })
      .populate<{ author: PopulatedUser }>('author', 'name email')
      .lean();

    res.status(200).json({
      success: true,
      data: docs
        .filter((d) => isPopulatedUser(d.author))
        .map((d) => ({
          id: String(d._id),
          expenseId: String(d.expenseId),
          groupId: String(d.groupId),
          author: toUserRef(d.author),
          body: d.body,
          createdAt: d.createdAt.toISOString(),
        })),
    });
  },
);

expensesRouter.post(
  '/groups/:groupId/expenses/:expenseId/comments',
  requireAuth,
  validateBody(commentSchema),
  async (req: AuthRequest, res: Response<ApiSuccess<ExpenseCommentDTO>>) => {
    const groupId = getObjectIdParam(req, 'groupId');
    const expenseId = getObjectIdParam(req, 'expenseId');
    const userId = req.user!.id;
    const { group } = await loadGroupForMember(groupId, userId);

    const expense = await ExpenseModel.findOne({ _id: expenseId, groupId })
      .select('description paidBy splits')
      .lean();
    if (!expense) {
      throw new AppError('Expense not found.', 404, 'EXPENSE_NOT_FOUND');
    }

    const { body } = req.body as { body: string };
    const created = await ExpenseCommentModel.create({
      groupId,
      expenseId,
      author: toObjectId(userId),
      body,
    });

    await logActivity({
      groupId,
      actorId: userId,
      actorName: req.user!.name,
      action: 'comment_added',
      summary: `${req.user!.name} commented on "${expense.description}"`,
    });

    await createNotifications({
      recipientIds: [String(expense.paidBy), ...expense.splits.map((s) => String(s.user))],
      excludeUserId: userId,
      type: 'comment_added',
      title: `New comment · ${group.name}`,
      message: `${req.user!.name} on "${expense.description}": ${body.slice(0, 120)}`,
      groupId,
    });

    res.status(201).json({
      success: true,
      data: {
        id: String(created._id),
        expenseId: String(created.expenseId),
        groupId: String(created.groupId),
        author: {
          id: userId,
          name: req.user!.name,
          email: req.user!.email,
        },
        body: created.body,
        createdAt: created.createdAt.toISOString(),
      },
    });
  },
);

expensesRouter.delete(
  '/groups/:groupId/expenses/:expenseId/comments/:commentId',
  requireAuth,
  async (req: AuthRequest, res: Response<ApiSuccess<{ deleted: true }>>) => {
    const groupId = getObjectIdParam(req, 'groupId');
    const expenseId = getObjectIdParam(req, 'expenseId');
    const commentId = getObjectIdParam(req, 'commentId');
    const { myRole } = await loadGroupForMember(groupId, req.user!.id);

    const comment = await ExpenseCommentModel.findOne({ _id: commentId, groupId, expenseId });
    if (!comment) {
      throw new AppError('Comment not found.', 404, 'NOT_FOUND');
    }

    if (String(comment.author) !== req.user!.id && myRole !== 'owner') {
      throw new AppError('You can only delete your own comments.', 403, 'FORBIDDEN');
    }

    await ExpenseCommentModel.deleteOne({ _id: commentId });
    res.status(200).json({ success: true, data: { deleted: true } });
  },
);
