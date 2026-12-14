import {
  CURRENCY_CODES,
  EXPENSE_CATEGORY_LABELS,
  paiseToDecimalString,
  type ActivityLogDTO,
  type ApiSuccess,
  type CurrencyCode,
  type GroupDetail,
  type GroupSummary,
} from '@spliteasy/shared';
import { randomBytes } from 'node:crypto';
import { Router, type Response } from 'express';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { requireAuth, type AuthRequest } from '../../middleware/auth.js';
import { assertNotDemoRestricted, isDemoRestricted } from '../../middleware/demoGuard.js';
import { validateBody } from '../../middleware/validate.js';
import { ActivityLogModel } from '../../models/ActivityLog.js';
import { ExpenseCommentModel } from '../../models/ExpenseComment.js';
import { ExpenseModel } from '../../models/Expense.js';
import { GroupModel } from '../../models/Group.js';
import { NotificationModel } from '../../models/Notification.js';
import { RecurringRuleModel } from '../../models/RecurringRule.js';
import { SettlementModel } from '../../models/Settlement.js';
import { UserModel } from '../../models/User.js';
import { AppError } from '../../utils/AppError.js';
import { generateInviteCode, getObjectIdParam, toObjectId } from '../../utils/objectId.js';
import { logActivity } from '../activity/activity.service.js';
import { createNotifications } from '../notifications/notification.service.js';
import {
  ACTIVE_EXPENSE_FILTER,
  CONFIRMED_SETTLEMENT_FILTER,
  buildGroupDetail,
  buildGroupSummaryForUser,
  computePersistedGroupState,
  isPopulatedUser,
  loadGroupForMember,
  type PopulatedUser,
} from './group.helpers.js';

const createGroupSchema = z.object({
  name: z.string().trim().min(2, 'Group name must be at least 2 characters.').max(80),
  description: z.string().trim().max(240).optional(),
  currency: z.enum(CURRENCY_CODES).optional(),
});

const updateGroupSchema = z.object({
  name: z.string().trim().min(2, 'Group name must be at least 2 characters.').max(80).optional(),
  description: z.string().trim().max(240).optional(),
  currency: z.enum(CURRENCY_CODES).optional(),
  archived: z.boolean().optional(),
  monthlyBudgetPaise: z.number().int().positive().nullable().optional(),
});

const remindSchema = z.object({
  targetUserId: z.string().min(1),
  amountPaise: z.number().int().positive(),
});

const joinGroupSchema = z.object({
  inviteCode: z.string().trim().toUpperCase().min(6, 'Enter a valid invite code.').max(12),
});

const addMemberSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address.'),
});

const shareSchema = z.object({
  enabled: z.boolean(),
  regenerate: z.boolean().optional(),
});

function escapeCsvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

async function createUniqueInviteCode(): Promise<string> {
  for (let i = 0; i < 6; i += 1) {
    const code = generateInviteCode();
    const exists = await GroupModel.exists({ inviteCode: code });
    if (!exists) return code;
  }
  throw new AppError('Could not generate a unique invite code. Please try again.', 500);
}

export const groupsRouter = Router();

groupsRouter.use(requireAuth);

groupsRouter.get('/', async (req: AuthRequest, res: Response<ApiSuccess<GroupSummary[]>>) => {
  const userId = req.user!.id;
  const includeArchived = req.query.includeArchived === 'true';
  const query: Record<string, unknown> = { 'members.user': toObjectId(userId) };
  if (!includeArchived) {
    query.$or = [{ archived: false }, { archived: { $exists: false } }];
  }

  const groups = await GroupModel.find(query).sort({ updatedAt: -1 }).lean();

  const summaries = await Promise.all(
    groups.map((group) => buildGroupSummaryForUser(group, userId)),
  );

  res.status(200).json({
    success: true,
    data: summaries.map((entry) => entry.summary),
  });
});

groupsRouter.post(
  '/',
  validateBody(createGroupSchema),
  async (req: AuthRequest, res: Response<ApiSuccess<GroupDetail>>) => {
    const userId = req.user!.id;
    const ownerId = toObjectId(userId);

    if (isDemoRestricted(req.user)) {
      const existingCount = await GroupModel.countDocuments({ 'members.user': ownerId });
      if (existingCount >= env.DEMO_MAX_GROUPS) {
        throw new AppError(
          `Demo preview is limited to ${env.DEMO_MAX_GROUPS} groups. Contact us for full production access.`,
          403,
          'DEMO_LIMIT_REACHED',
        );
      }
    }

    const { name, description, currency } = req.body as {
      name: string;
      description?: string;
      currency?: CurrencyCode;
    };

    const inviteCode = await createUniqueInviteCode();

    const group = await GroupModel.create({
      name,
      description: description ?? '',
      currency: currency ?? req.user!.defaultCurrency,
      inviteCode,
      createdBy: ownerId,
      members: [{ user: ownerId, role: 'owner', joinedAt: new Date() }],
    });

    await logActivity({
      groupId: group._id,
      actorId: userId,
      actorName: req.user!.name,
      action: 'group_created',
      summary: `${req.user!.name} created "${name}"`,
    });

    const detail = await buildGroupDetail(group._id, userId);

    res.status(201).json({
      success: true,
      data: detail,
    });
  },
);

groupsRouter.post(
  '/join',
  validateBody(joinGroupSchema),
  async (req: AuthRequest, res: Response<ApiSuccess<GroupDetail>>) => {
    const userId = req.user!.id;
    const { inviteCode } = req.body as { inviteCode: string };

    const group = await GroupModel.findOne({ inviteCode });
    if (!group) {
      throw new AppError('No group found with that invite code.', 404, 'GROUP_NOT_FOUND');
    }

    const alreadyMember = group.members.some((m) => String(m.user) === userId);
    if (!alreadyMember) {
      group.members.push({
        user: toObjectId(userId),
        role: 'member',
        joinedAt: new Date(),
      });
      await group.save();

      await logActivity({
        groupId: group._id,
        actorId: userId,
        actorName: req.user!.name,
        action: 'member_joined',
        summary: `${req.user!.name} joined using the invite code`,
      });
    }

    const detail = await buildGroupDetail(group._id, userId);

    res.status(200).json({
      success: true,
      data: detail,
    });
  },
);

groupsRouter.get('/:groupId', async (req: AuthRequest, res: Response<ApiSuccess<GroupDetail>>) => {
  const groupId = getObjectIdParam(req, 'groupId');
  const detail = await buildGroupDetail(groupId, req.user!.id);

  res.status(200).json({
    success: true,
    data: detail,
  });
});

groupsRouter.patch(
  '/:groupId',
  validateBody(updateGroupSchema),
  async (req: AuthRequest, res: Response<ApiSuccess<GroupDetail>>) => {
    const groupId = getObjectIdParam(req, 'groupId');
    const userId = req.user!.id;
    const { group } = await loadGroupForMember(groupId, userId);

    const { name, description, currency, archived, monthlyBudgetPaise } = req.body as {
      name?: string;
      description?: string;
      currency?: CurrencyCode;
      archived?: boolean;
      monthlyBudgetPaise?: number | null;
    };

    if (currency !== undefined && currency !== group.currency) {
      const [expenseExists, settlementExists] = await Promise.all([
        ExpenseModel.exists({ groupId }),
        SettlementModel.exists({ groupId }),
      ]);
      if (expenseExists || settlementExists) {
        throw new AppError(
          'Currency cannot be changed once expenses or settlements exist in this group.',
          409,
          'CURRENCY_LOCKED',
        );
      }
      group.currency = currency;
    }

    if (name !== undefined) group.name = name;
    if (description !== undefined) group.description = description;
    if (monthlyBudgetPaise !== undefined) group.monthlyBudgetPaise = monthlyBudgetPaise;

    let archiveChanged: boolean | null = null;
    if (archived !== undefined && archived !== (group.archived ?? false)) {
      group.archived = archived;
      archiveChanged = archived;
    }
    await group.save();

    if (archiveChanged !== null) {
      await logActivity({
        groupId: group._id,
        actorId: userId,
        actorName: req.user!.name,
        action: archiveChanged ? 'group_archived' : 'group_restored',
        summary: archiveChanged
          ? `${req.user!.name} archived "${group.name}"`
          : `${req.user!.name} restored "${group.name}" from archive`,
      });
    }

    const detail = await buildGroupDetail(group._id, userId);
    res.status(200).json({
      success: true,
      data: detail,
    });
  },
);

groupsRouter.delete(
  '/:groupId',
  async (req: AuthRequest, res: Response<ApiSuccess<{ deleted: true }>>) => {
    const groupId = getObjectIdParam(req, 'groupId');
    const { myRole } = await loadGroupForMember(groupId, req.user!.id);
    assertNotDemoRestricted(req.user, 'Deleting groups');

    if (myRole !== 'owner') {
      throw new AppError('Only the group owner can delete this group.', 403, 'FORBIDDEN');
    }

    await Promise.all([
      ExpenseModel.deleteMany({ groupId }),
      ExpenseCommentModel.deleteMany({ groupId }),
      SettlementModel.deleteMany({ groupId }),
      RecurringRuleModel.deleteMany({ groupId }),
      ActivityLogModel.deleteMany({ groupId }),
      NotificationModel.deleteMany({ groupId }),
      GroupModel.deleteOne({ _id: groupId }),
    ]);

    res.status(200).json({
      success: true,
      data: { deleted: true },
    });
  },
);

groupsRouter.post(
  '/:groupId/regenerate-invite',
  async (req: AuthRequest, res: Response<ApiSuccess<GroupDetail>>) => {
    const groupId = getObjectIdParam(req, 'groupId');
    const userId = req.user!.id;
    const { group, myRole } = await loadGroupForMember(groupId, userId);
    assertNotDemoRestricted(req.user, 'Resetting invite codes');

    if (myRole !== 'owner') {
      throw new AppError('Only the group owner can reset the invite code.', 403, 'FORBIDDEN');
    }

    group.inviteCode = await createUniqueInviteCode();
    await group.save();

    const detail = await buildGroupDetail(group._id, userId);
    res.status(200).json({
      success: true,
      data: detail,
    });
  },
);

groupsRouter.post(
  '/:groupId/share',
  validateBody(shareSchema),
  async (req: AuthRequest, res: Response<ApiSuccess<GroupDetail>>) => {
    const groupId = getObjectIdParam(req, 'groupId');
    const userId = req.user!.id;
    const { group, myRole } = await loadGroupForMember(groupId, userId);
    assertNotDemoRestricted(req.user, 'Public statement sharing');

    if (myRole !== 'owner') {
      throw new AppError(
        'Only the group owner can manage the public statement link.',
        403,
        'FORBIDDEN',
      );
    }

    const { enabled, regenerate } = req.body as { enabled: boolean; regenerate?: boolean };
    group.shareEnabled = enabled;

    if (enabled && (!group.shareToken || regenerate)) {
      group.shareToken = randomBytes(16).toString('hex');
    }

    await group.save();

    await logActivity({
      groupId: group._id,
      actorId: userId,
      actorName: req.user!.name,
      action: 'share_updated',
      summary: enabled
        ? `${req.user!.name} ${regenerate ? 'regenerated' : 'enabled'} the read-only statement link`
        : `${req.user!.name} disabled the read-only statement link`,
    });

    const detail = await buildGroupDetail(group._id, userId);
    res.status(200).json({
      success: true,
      data: detail,
    });
  },
);

groupsRouter.get(
  '/:groupId/activity',
  async (req: AuthRequest, res: Response<ApiSuccess<ActivityLogDTO[]>>) => {
    const groupId = getObjectIdParam(req, 'groupId');
    await loadGroupForMember(groupId, req.user!.id);

    const logs = await ActivityLogModel.find({ groupId }).sort({ createdAt: -1 }).limit(60).lean();

    res.status(200).json({
      success: true,
      data: logs.map((entry) => ({
        id: String(entry._id),
        groupId: String(entry.groupId),
        actorName: entry.actorName,
        action: entry.action,
        summary: entry.summary,
        ...(entry.amountPaise !== undefined ? { amountPaise: entry.amountPaise } : {}),
        ...(entry.currency !== undefined ? { currency: entry.currency } : {}),
        createdAt: entry.createdAt.toISOString(),
      })),
    });
  },
);

groupsRouter.post(
  '/:groupId/remind',
  validateBody(remindSchema),
  async (req: AuthRequest, res: Response<ApiSuccess<{ sent: true }>>) => {
    const groupId = getObjectIdParam(req, 'groupId');
    const userId = req.user!.id;
    const { group } = await loadGroupForMember(groupId, userId);
    const { targetUserId, amountPaise } = req.body as {
      targetUserId: string;
      amountPaise: number;
    };

    if (targetUserId === userId) {
      throw new AppError('You cannot send a reminder to yourself.', 400, 'INVALID_TARGET');
    }

    const memberIds = new Set(group.members.map((m) => String(m.user)));
    if (!memberIds.has(targetUserId)) {
      throw new AppError('Member not found in this group.', 404, 'MEMBER_NOT_FOUND');
    }

    const target = await UserModel.findById(targetUserId).select('name').lean();
    await createNotifications({
      recipientIds: [targetUserId],
      type: 'payment_reminder',
      title: `Payment reminder · ${group.name}`,
      message: `${req.user!.name} sent a friendly reminder for ${(amountPaise / 100).toFixed(2)} ${group.currency}.`,
      groupId: group._id,
    });

    await logActivity({
      groupId: group._id,
      actorId: userId,
      actorName: req.user!.name,
      action: 'reminder_sent',
      summary: `${req.user!.name} reminded ${target?.name ?? 'a member'} to settle`,
      amountPaise,
      currency: group.currency,
    });

    res.status(200).json({ success: true, data: { sent: true } });
  },
);

groupsRouter.get('/:groupId/export.csv', async (req: AuthRequest, res: Response) => {
  const groupId = getObjectIdParam(req, 'groupId');
  const { group } = await loadGroupForMember(groupId, req.user!.id);
  assertNotDemoRestricted(req.user, 'CSV ledger export');

  const [expenses, settlements] = await Promise.all([
    ExpenseModel.find({ groupId, ...ACTIVE_EXPENSE_FILTER })
      .sort({ incurredAt: -1, createdAt: -1 })
      .populate<{ paidBy: PopulatedUser }>('paidBy', 'name email')
      .populate<{ splits: Array<{ user: PopulatedUser; amountPaise: number }> }>(
        'splits.user',
        'name email',
      )
      .lean(),
    SettlementModel.find({ groupId, ...CONFIRMED_SETTLEMENT_FILTER })
      .sort({ settledAt: -1, createdAt: -1 })
      .populate<{ fromUser: PopulatedUser }>('fromUser', 'name email')
      .populate<{ toUser: PopulatedUser }>('toUser', 'name email')
      .lean(),
  ]);

  const rows: string[] = [
    [
      'Type',
      'Date',
      'Description',
      'Category',
      'Paid By / From',
      'Split / To',
      'Currency',
      'Amount',
      'Notes',
    ]
      .map(escapeCsvCell)
      .join(','),
  ];

  for (const exp of expenses) {
    const paidByName = isPopulatedUser(exp.paidBy) ? exp.paidBy.name : 'Unknown';
    const splitDetails = exp.splits
      .filter((s) => isPopulatedUser(s.user))
      .map((s) => `${s.user.name}: ${paiseToDecimalString(s.amountPaise)}`)
      .join(' | ');

    rows.push(
      [
        'Expense',
        exp.incurredAt.toISOString().slice(0, 10),
        exp.description,
        EXPENSE_CATEGORY_LABELS[exp.category] ?? exp.category,
        paidByName,
        splitDetails,
        exp.currency,
        paiseToDecimalString(exp.amountPaise),
        exp.notes ?? '',
      ]
        .map(escapeCsvCell)
        .join(','),
    );
  }

  for (const st of settlements) {
    const fromName = isPopulatedUser(st.fromUser) ? st.fromUser.name : 'Unknown';
    const toName = isPopulatedUser(st.toUser) ? st.toUser.name : 'Unknown';

    rows.push(
      [
        'Settlement',
        st.settledAt.toISOString().slice(0, 10),
        `Payment from ${fromName} to ${toName}`,
        'Settlement',
        fromName,
        toName,
        st.currency,
        paiseToDecimalString(st.amountPaise),
        st.note ?? '',
      ]
        .map(escapeCsvCell)
        .join(','),
    );
  }

  const slug =
    group.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'group';

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="spliteasy-${slug}.csv"`);
  res.status(200).send(rows.join('\n'));
});

groupsRouter.post(
  '/:groupId/members',
  validateBody(addMemberSchema),
  async (req: AuthRequest, res: Response<ApiSuccess<GroupDetail>>) => {
    const groupId = getObjectIdParam(req, 'groupId');
    const userId = req.user!.id;
    const { group } = await loadGroupForMember(groupId, userId);
    const { email } = req.body as { email: string };

    const target = await UserModel.findOne({ email }).select('_id name email').lean();
    if (!target) {
      throw new AppError(
        'No registered account found for that email. Share the group invite code instead.',
        404,
        'USER_NOT_FOUND',
      );
    }

    const alreadyMember = group.members.some((m) => String(m.user) === String(target._id));
    if (alreadyMember) {
      throw new AppError('This person is already a member of the group.', 409, 'ALREADY_MEMBER');
    }

    group.members.push({
      user: target._id,
      role: 'member',
      joinedAt: new Date(),
    });
    await group.save();

    await logActivity({
      groupId: group._id,
      actorId: userId,
      actorName: req.user!.name,
      action: 'member_added',
      summary: `${req.user!.name} added ${target.name}`,
    });

    await createNotifications({
      recipientIds: [String(target._id)],
      type: 'group_invite',
      title: `Added to ${group.name}`,
      message: `${req.user!.name} added you to "${group.name}".`,
      groupId: group._id,
    });

    const detail = await buildGroupDetail(group._id, userId);
    res.status(201).json({
      success: true,
      data: detail,
    });
  },
);

groupsRouter.delete(
  '/:groupId/members/:userId',
  async (req: AuthRequest, res: Response<ApiSuccess<{ removed: true }>>) => {
    const groupId = getObjectIdParam(req, 'groupId');
    const targetUserId = String(getObjectIdParam(req, 'userId'));
    const currentUserId = req.user!.id;
    const { group, myRole } = await loadGroupForMember(groupId, currentUserId);

    const isSelf = targetUserId === currentUserId;
    if (!isSelf && myRole !== 'owner') {
      throw new AppError('Only the group owner can remove other members.', 403, 'FORBIDDEN');
    }

    const targetMember = group.members.find((m) => String(m.user) === targetUserId);
    if (!targetMember) {
      throw new AppError('Member not found in this group.', 404, 'MEMBER_NOT_FOUND');
    }

    if (targetMember.role === 'owner' && group.members.length > 1) {
      throw new AppError(
        'The group owner cannot leave while other members remain. Delete the group instead.',
        409,
        'OWNER_CANNOT_LEAVE',
      );
    }

    const state = await computePersistedGroupState(groupId);
    const targetInfo = state.memberMap.get(targetUserId);
    const balance = state.balances.find((b) => b.userId === targetUserId)?.netBalancePaise ?? 0;

    if (balance !== 0) {
      throw new AppError(
        'Settle all balances for this member before removing them from the group.',
        409,
        'UNSETTLED_BALANCE',
      );
    }

    if (group.members.length === 1 && isSelf) {
      await Promise.all([
        ExpenseModel.deleteMany({ groupId }),
        SettlementModel.deleteMany({ groupId }),
        RecurringRuleModel.deleteMany({ groupId }),
        ActivityLogModel.deleteMany({ groupId }),
        GroupModel.deleteOne({ _id: groupId }),
      ]);
    } else {
      group.members = group.members.filter((m) => String(m.user) !== targetUserId);
      await group.save();
      await logActivity({
        groupId: group._id,
        actorId: currentUserId,
        actorName: req.user!.name,
        action: 'member_removed',
        summary: isSelf
          ? `${req.user!.name} left the group`
          : `${req.user!.name} removed ${targetInfo?.name ?? 'a member'}`,
      });
    }

    res.status(200).json({
      success: true,
      data: { removed: true },
    });
  },
);
