import { CURRENCY_CODES, type ActivityAction, type CurrencyCode } from '@spliteasy/shared';
import mongoose, { Schema, type Document, type Types } from 'mongoose';

const ACTIVITY_ACTIONS: ActivityAction[] = [
  'group_created',
  'group_archived',
  'group_restored',
  'member_joined',
  'member_added',
  'member_removed',
  'expense_added',
  'expense_updated',
  'expense_deleted',
  'expense_restored',
  'comment_added',
  'settlement_recorded',
  'settlement_reported',
  'settlement_confirmed',
  'settlement_cancelled',
  'settlement_deleted',
  'reminder_sent',
  'recurring_created',
  'recurring_posted',
  'share_updated',
];

export interface ActivityLogDocument extends Document {
  groupId: Types.ObjectId;
  actor: Types.ObjectId;
  actorName: string;
  action: ActivityAction;
  summary: string;
  amountPaise?: number;
  currency?: CurrencyCode;
  createdAt: Date;
}

const activityLogSchema = new Schema<ActivityLogDocument>(
  {
    groupId: {
      type: Schema.Types.ObjectId,
      ref: 'Group',
      required: true,
      index: true,
    },
    actor: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    actorName: {
      type: String,
      required: true,
      trim: true,
    },
    action: {
      type: String,
      enum: ACTIVITY_ACTIONS,
      required: true,
    },
    summary: {
      type: String,
      required: true,
      trim: true,
      maxlength: 260,
    },
    amountPaise: {
      type: Number,
    },
    currency: {
      type: String,
      enum: CURRENCY_CODES,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  },
);

activityLogSchema.index({ groupId: 1, createdAt: -1 });

export const ActivityLogModel = mongoose.model<ActivityLogDocument>(
  'ActivityLog',
  activityLogSchema,
);
