import type { CurrencyCode } from '@spliteasy/shared';
import type { NextFunction, Request, Response } from 'express';
import { UserModel } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { verifyAuthToken } from '../utils/jwt.js';

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  defaultCurrency: CurrencyCode;
  upiId: string;
  isDemo: boolean;
  createdAt: Date;
}

export interface AuthRequest extends Request {
  user?: AuthenticatedUser;
}

export async function requireAuth(
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    next(new AppError('Authentication required.', 401, 'UNAUTHORIZED'));
    return;
  }

  const token = header.slice(7).trim();
  const payload = verifyAuthToken(token);
  if (!payload) {
    next(
      new AppError(
        'Your session is invalid or expired. Please sign in again.',
        401,
        'UNAUTHORIZED',
      ),
    );
    return;
  }

  const user = await UserModel.findById(payload.sub)
    .select('name email defaultCurrency upiId isDemo createdAt')
    .lean();

  if (!user) {
    next(new AppError('Account not found.', 401, 'UNAUTHORIZED'));
    return;
  }

  req.user = {
    id: String(user._id),
    name: user.name,
    email: user.email,
    defaultCurrency: user.defaultCurrency,
    upiId: user.upiId ?? '',
    isDemo: Boolean(user.isDemo),
    createdAt: user.createdAt,
  };

  next();
}
