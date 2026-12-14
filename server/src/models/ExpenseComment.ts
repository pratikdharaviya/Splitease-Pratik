import mongoose, { Schema, type Document, type Types } from 'mongoose';

export interface ExpenseCommentDocument extends Document {
  groupId: Types.ObjectId;
  expenseId: Types.ObjectId;
  author: Types.ObjectId;
  body: string;
  createdAt: Date;
  updatedAt: Date;
}

const expenseCommentSchema = new Schema<ExpenseCommentDocument>(
  {
    groupId: {
      type: Schema.Types.ObjectId,
      ref: 'Group',
      required: true,
      index: true,
    },
    expenseId: {
      type: Schema.Types.ObjectId,
      ref: 'Expense',
      required: true,
      index: true,
    },
    author: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    body: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 500,
    },
  },
  { timestamps: true },
);

expenseCommentSchema.index({ expenseId: 1, createdAt: 1 });

export const ExpenseCommentModel = mongoose.model<ExpenseCommentDocument>(
  'ExpenseComment',
  expenseCommentSchema,
);
