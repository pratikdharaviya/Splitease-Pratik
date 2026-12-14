import { CURRENCY_CODES, type CurrencyCode, type GroupRole } from '@spliteasy/shared';
import mongoose, { Schema, type Document, type Types } from 'mongoose';

export interface GroupMemberSubdoc {
  user: Types.ObjectId;
  role: GroupRole;
  joinedAt: Date;
}

export interface GroupDocument extends Document {
  name: string;
  description: string;
  currency: CurrencyCode;
  inviteCode: string;
  archived: boolean;
  monthlyBudgetPaise: number | null;
  shareEnabled: boolean;
  shareToken: string | null;
  createdBy: Types.ObjectId;
  members: GroupMemberSubdoc[];
  createdAt: Date;
  updatedAt: Date;
}

const groupMemberSchema = new Schema<GroupMemberSubdoc>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    role: {
      type: String,
      enum: ['owner', 'member'],
      default: 'member',
    },
    joinedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false },
);

const groupSchema = new Schema<GroupDocument>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    description: {
      type: String,
      default: '',
      trim: true,
      maxlength: 240,
    },
    currency: {
      type: String,
      enum: CURRENCY_CODES,
      default: 'INR',
    },
    inviteCode: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    archived: {
      type: Boolean,
      default: false,
    },
    monthlyBudgetPaise: {
      type: Number,
      default: null,
      min: 1,
    },
    shareEnabled: {
      type: Boolean,
      default: false,
    },
    shareToken: {
      type: String,
      default: undefined,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    members: {
      type: [groupMemberSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  },
);

groupSchema.index({ 'members.user': 1 });
groupSchema.index(
  { shareToken: 1 },
  { unique: true, partialFilterExpression: { shareToken: { $type: 'string' } } },
);

export const GroupModel = mongoose.model<GroupDocument>('Group', groupSchema);
