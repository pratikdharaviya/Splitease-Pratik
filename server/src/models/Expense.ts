import {
  CURRENCY_CODES,
  EXPENSE_CATEGORIES,
  SPLIT_TYPES,
  type CurrencyCode,
  type ExpenseCategory,
  type SplitType,
} from '@spliteasy/shared';
import mongoose, { Schema, type Document, type Types } from 'mongoose';

export interface ExpenseSplitSubdoc {
  user: Types.ObjectId;
  amountPaise: number;
  percentage?: number;
  shares?: number;
}

export interface ExpenseDocument extends Document {
  groupId: Types.ObjectId;
  description: string;
  category: ExpenseCategory;
  amountPaise: number;
  currency: CurrencyCode;
  paidBy: Types.ObjectId;
  splitType: SplitType;
  splits: ExpenseSplitSubdoc[];
  incurredAt: Date;
  notes: string;
  deletedAt: Date | null;
  deletedBy: Types.ObjectId | null;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const expenseSplitSchema = new Schema<ExpenseSplitSubdoc>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    amountPaise: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'Split amount must be an integer in minor units.',
      },
    },
    percentage: {
      type: Number,
      min: 0,
      max: 100,
    },
    shares: {
      type: Number,
      min: 0,
      max: 1000,
    },
  },
  { _id: false },
);

const expenseSchema = new Schema<ExpenseDocument>(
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
      default: 'other',
    },
    amountPaise: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: 'Expense amount must be a positive integer in minor units.',
      },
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
      type: [expenseSplitSchema],
      required: true,
      validate: {
        validator: (value: ExpenseSplitSubdoc[]) => value.length > 0,
        message: 'Expense must include at least one split participant.',
      },
    },
    incurredAt: {
      type: Date,
      default: Date.now,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
      maxlength: 500,
    },
    deletedAt: {
      type: Date,
      default: null,
      index: true,
    },
    deletedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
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

expenseSchema.index({ groupId: 1, incurredAt: -1, createdAt: -1 });

export const ExpenseModel = mongoose.model<ExpenseDocument>('Expense', expenseSchema);
