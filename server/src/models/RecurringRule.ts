import {
  CURRENCY_CODES,
  EXPENSE_CATEGORIES,
  RECURRING_FREQUENCIES,
  SPLIT_TYPES,
  type CurrencyCode,
  type ExpenseCategory,
  type RecurringFrequency,
  type SplitType,
} from '@spliteasy/shared';
import mongoose, { Schema, type Document, type Types } from 'mongoose';
import type { ExpenseSplitSubdoc } from './Expense.js';

export interface RecurringRuleDocument extends Document {
  groupId: Types.ObjectId;
  description: string;
  category: ExpenseCategory;
  amountPaise: number;
  currency: CurrencyCode;
  paidBy: Types.ObjectId;
  splitType: SplitType;
  splits: ExpenseSplitSubdoc[];
  frequency: RecurringFrequency;
  nextDueDate: Date;
  active: boolean;
  lastRunAt: Date | null;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const recurringSplitSchema = new Schema<ExpenseSplitSubdoc>(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    amountPaise: {
      type: Number,
      required: true,
      min: 0,
      validate: { validator: Number.isInteger, message: 'Split amount must be integer paise.' },
    },
    percentage: { type: Number, min: 0, max: 100 },
    shares: { type: Number, min: 0, max: 1000 },
  },
  { _id: false },
);

const recurringRuleSchema = new Schema<RecurringRuleDocument>(
  {
    groupId: {
      type: Schema.Types.ObjectId,
      ref: 'Group',
      required: true,
      index: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 120,
    },
    category: {
      type: String,
      enum: EXPENSE_CATEGORIES,
      default: 'rent',
    },
    amountPaise: {
      type: Number,
      required: true,
      min: 1,
      validate: { validator: Number.isInteger, message: 'Amount must be integer paise.' },
    },
    currency: {
      type: String,
      enum: CURRENCY_CODES,
      required: true,
    },
    paidBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    splitType: {
      type: String,
      enum: SPLIT_TYPES,
      default: 'equal',
    },
    splits: {
      type: [recurringSplitSchema],
      required: true,
      validate: {
        validator: (value: ExpenseSplitSubdoc[]) => value.length > 0,
        message: 'At least one participant is required.',
      },
    },
    frequency: {
      type: String,
      enum: RECURRING_FREQUENCIES,
      default: 'monthly',
    },
    nextDueDate: {
      type: Date,
      required: true,
    },
    active: {
      type: Boolean,
      default: true,
    },
    lastRunAt: {
      type: Date,
      default: null,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  { timestamps: true },
);

recurringRuleSchema.index({ groupId: 1, active: 1, nextDueDate: 1 });

export const RecurringRuleModel = mongoose.model<RecurringRuleDocument>(
  'RecurringRule',
  recurringRuleSchema,
);
