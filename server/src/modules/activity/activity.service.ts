import type { ActivityAction, CurrencyCode } from '@spliteasy/shared';
import type { Types } from 'mongoose';
import { ActivityLogModel } from '../../models/ActivityLog.js';
import { toObjectId } from '../../utils/objectId.js';

interface LogInput {
  groupId: Types.ObjectId;
  actorId: string;
  actorName: string;
  action: ActivityAction;
  summary: string;
  amountPaise?: number;
  currency?: CurrencyCode;
}

export async function logActivity(input: LogInput): Promise<void> {
  try {
    await ActivityLogModel.create({
      groupId: input.groupId,
      actor: toObjectId(input.actorId),
      actorName: input.actorName,
      action: input.action,
      summary: input.summary,
      ...(input.amountPaise !== undefined ? { amountPaise: input.amountPaise } : {}),
      ...(input.currency !== undefined ? { currency: input.currency } : {}),
    });
  } catch (err) {
    console.warn('Activity log write skipped:', err instanceof Error ? err.message : err);
  }
}
