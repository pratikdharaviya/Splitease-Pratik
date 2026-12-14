import type { NotificationType } from '@spliteasy/shared';
import mongoose, { Schema, type Document, type Types } from 'mongoose';

const NOTIFICATION_TYPES: NotificationType[] = [
  'group_invite',
  'expense_added',
  'comment_added',
  'payment_reported',
  'payment_confirmed',
  'payment_cancelled',
  'payment_reminder',
];

export interface NotificationDocument extends Document {
  recipient: Types.ObjectId;
  type: NotificationType;
  title: string;
  message: string;
  groupId?: Types.ObjectId;
  read: boolean;
  createdAt: Date;
}

const notificationSchema = new Schema<NotificationDocument>(
  {
    recipient: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: NOTIFICATION_TYPES,
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 260,
    },
    groupId: {
      type: Schema.Types.ObjectId,
      ref: 'Group',
    },
    read: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  },
);

notificationSchema.index({ recipient: 1, read: 1, createdAt: -1 });

export const NotificationModel = mongoose.model<NotificationDocument>(
  'Notification',
  notificationSchema,
);
