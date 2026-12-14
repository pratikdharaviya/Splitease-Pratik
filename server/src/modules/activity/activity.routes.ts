import type { ActivityLogDTO, ApiSuccess } from '@spliteasy/shared';
import { Router, type Response } from 'express';
import { requireAuth, type AuthRequest } from '../../middleware/auth.js';
import { ActivityLogModel } from '../../models/ActivityLog.js';
import { GroupModel } from '../../models/Group.js';
import { toObjectId } from '../../utils/objectId.js';

export const activityRouter = Router();

activityRouter.get(
  '/',
  requireAuth,
  async (req: AuthRequest, res: Response<ApiSuccess<ActivityLogDTO[]>>) => {
    const userId = req.user!.id;
    const groups = await GroupModel.find({ 'members.user': toObjectId(userId) })
      .select('_id name')
      .lean();

    if (groups.length === 0) {
      res.status(200).json({ success: true, data: [] });
      return;
    }

    const groupNameMap = new Map(groups.map((g) => [String(g._id), g.name]));
    const allowedIds = new Set(groups.map((g) => String(g._id)));

    const groupIdFilter = typeof req.query.groupId === 'string' ? req.query.groupId : '';
    const actionFilter = typeof req.query.action === 'string' ? req.query.action : '';

    const query: Record<string, unknown> = {
      groupId:
        groupIdFilter && allowedIds.has(groupIdFilter)
          ? toObjectId(groupIdFilter)
          : { $in: groups.map((g) => g._id) },
    };
    if (actionFilter && actionFilter !== 'all') {
      query.action = actionFilter;
    }

    const logs = await ActivityLogModel.find(query).sort({ createdAt: -1 }).limit(100).lean();

    res.status(200).json({
      success: true,
      data: logs.map((entry) => ({
        id: String(entry._id),
        groupId: String(entry.groupId),
        groupName: groupNameMap.get(String(entry.groupId)),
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
