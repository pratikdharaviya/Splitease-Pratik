import { CURRENCY_CODES, type CurrencyCode, type SettlementStatus } from '@spliteasy/shared';
import mongoose, { Schema, type Document, type Types } from 'mongoose';

export interface SettlementDocument extends Document {
  groupId: Types.ObjectId;
  fromUser: Types.ObjectId;
  toUser: Types.ObjectId;
  amountPaise: number;
  currency: CurrencyCode;
  status: SettlementStatus;
  reference: string;
  note: string;
  settledAt: Date;
  confirmedAt: Date | null;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const settlementSchema = new Schema<SettlementDocument>(
  {
    groupId: {
      type: Schema.Types.ObjectId,
      ref: 'Group',
      required: true,
      index: true,
    },
    fromUser: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    toUser: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    amountPaise: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: 'Settlement amount must be a positive integer in minor units.',
      },
    },
    currency: {
      type: String,
      enum: CURRENCY_CODES,
      required: true,
    },
    status: {
      type: String,
      enum: ['confirmed', 'pending', 'cancelled'],
      default: 'confirmed',
    },
    reference: {
      type: String,
      default: '',
      trim: true,
      maxlength: 80,
    },
    note: {
      type: String,
      default: '',
      trim: true,
      maxlength: 240,
    },
    settledAt: {
      type: Date,
      default: Date.now,
    },
    confirmedAt: {
      type: Date,
      default: null,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
  },
);

settlementSchema.index({ groupId: 1, settledAt: -1, createdAt: -1 });

export const SettlementModel = mongoose.model<SettlementDocument>('Settlement', settlementSchema);
