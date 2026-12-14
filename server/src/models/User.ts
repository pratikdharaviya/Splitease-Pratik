import { CURRENCY_CODES, type CurrencyCode } from '@spliteasy/shared';
import mongoose, { Schema, type Document } from 'mongoose';

export interface UserDocument extends Document {
  name: string;
  email: string;
  passwordHash: string;
  defaultCurrency: CurrencyCode;
  upiId: string;
  isDemo: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<UserDocument>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 160,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    defaultCurrency: {
      type: String,
      enum: CURRENCY_CODES,
      default: 'INR',
    },
    upiId: {
      type: String,
      default: '',
      trim: true,
      maxlength: 100,
    },
    isDemo: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  },
);

export const UserModel = mongoose.model<UserDocument>('User', userSchema);
