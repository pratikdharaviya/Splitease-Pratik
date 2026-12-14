import type { ApiSuccess, NotificationDTO } from '@spliteasy/shared';
import { Router, type Response } from 'express';
import { requireAuth, type AuthRequest } from '../../middleware/auth.js';
import { GroupModel } from '../../models/Group.js';
import { NotificationModel } from '../../models/Notification.js';
import { AppError } from '../../utils/AppError.js';
import { getObjectIdParam, toObjectId } from '../../utils/objectId.js';

export const notificationsRouter = Router();

notificationsRouter.get(
  '/',
  requireAuth,
  async (
    req: AuthRequest,
    res: Response<ApiSuccess<{ items: NotificationDTO[]; unreadCount: number }>>,
  ) => {
    const userId = toObjectId(req.user!.id);

    const [items, unreadCount] = await Promise.all([
      NotificationModel.find({ recipient: userId }).sort({ createdAt: -1 }).limit(50).lean(),
      NotificationModel.countDocuments({ recipient: userId, read: false }),
    ]);

    const groupIds = items
      .map((item) => item.groupId)
      .filter((id): id is NonNullable<typeof id> => Boolean(id));
    const groups =
      groupIds.length > 0
        ? await GroupModel.find({ _id: { $in: groupIds } })
            .select('_id name')
            .lean()
        : [];
    const groupNameMap = new Map(groups.map((g) => [String(g._id), g.name]));

    res.status(200).json({
      success: true,
      data: {
        unreadCount,
        items: items.map((item) => ({
          id: String(item._id),
          type: item.type,
          title: item.title,
          message: item.message,
          ...(item.groupId
            ? {
                groupId: String(item.groupId),
                groupName: groupNameMap.get(String(item.groupId)),
              }
            : {}),
          read: item.read,
          createdAt: item.createdAt.toISOString(),
        })),
      },
    });
  },
);

notificationsRouter.patch(
  '/:notificationId/read',
  requireAuth,
  async (req: AuthRequest, res: Response<ApiSuccess<{ read: true }>>) => {
    const notificationId = getObjectIdParam(req, 'notificationId');
    const updated = await NotificationModel.findOneAndUpdate(
      { _id: notificationId, recipient: toObjectId(req.user!.id) },
      { $set: { read: true } },
    );

    if (!updated) {
      throw new AppError('Notification not found.', 404, 'NOT_FOUND');
    }

    res.status(200).json({ success: true, data: { read: true } });
  },
);

notificationsRouter.post(
  '/read-all',
  requireAuth,
  async (req: AuthRequest, res: Response<ApiSuccess<{ updated: number }>>) => {
    const result = await NotificationModel.updateMany(
      { recipient: toObjectId(req.user!.id), read: false },
      { $set: { read: true } },
    );
    res.status(200).json({ success: true, data: { updated: result.modifiedCount } });
  },
);
