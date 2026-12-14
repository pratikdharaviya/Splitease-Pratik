import type { NotificationType } from '@spliteasy/shared';
import type { Types } from 'mongoose';
import { NotificationModel } from '../../models/Notification.js';
import { toObjectId } from '../../utils/objectId.js';

interface NotifyInput {
  recipientIds: string[];
  excludeUserId?: string;
  type: NotificationType;
  title: string;
  message: string;
  groupId?: Types.ObjectId;
}

export async function createNotifications(input: NotifyInput): Promise<void> {
  try {
    const targets = [...new Set(input.recipientIds)].filter(
      (id) => id && id !== input.excludeUserId,
    );
    if (targets.length === 0) return;

    await NotificationModel.insertMany(
      targets.map((recipientId) => ({
        recipient: toObjectId(recipientId),
        type: input.type,
        title: input.title,
        message: input.message,
        ...(input.groupId ? { groupId: input.groupId } : {}),
        read: false,
      })),
    );
  } catch (err) {
    console.warn('Notification dispatch skipped:', err instanceof Error ? err.message : err);
  }
}
