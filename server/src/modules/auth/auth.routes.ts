import type { ApiSuccess, AuthResponse, UserSummary } from '@spliteasy/shared';
import bcrypt from 'bcryptjs';
import { Router, type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import { requireAuth, type AuthRequest } from '../../middleware/auth.js';
import { assertNotDemoRestricted } from '../../middleware/demoGuard.js';
import { validateBody } from '../../middleware/validate.js';
import { UserModel } from '../../models/User.js';
import { AppError } from '../../utils/AppError.js';
import { signAuthToken } from '../../utils/jwt.js';
import {
  changePasswordSchema,
  loginSchema,
  registerSchema,
  updateProfileSchema,
} from './auth.schemas.js';

function toUserSummary(user: {
  _id?: unknown;
  id?: string;
  name: string;
  email: string;
  defaultCurrency: UserSummary['defaultCurrency'];
  upiId?: string;
  isDemo?: boolean;
  createdAt: Date;
}): UserSummary {
  return {
    id: user.id ?? String(user._id),
    name: user.name,
    email: user.email,
    defaultCurrency: user.defaultCurrency,
    upiId: user.upiId ?? '',
    isDemo: Boolean(user.isDemo),
    createdAt: user.createdAt.toISOString(),
  };
}

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      message: 'Too many authentication attempts. Please try again in a few minutes.',
      code: 'RATE_LIMITED',
    },
  },
});

export const authRouter = Router();

authRouter.post(
  '/register',
  authLimiter,
  validateBody(registerSchema),
  async (req, res: Response<ApiSuccess<AuthResponse>>) => {
    const { name, email, password, defaultCurrency } = req.body as {
      name: string;
      email: string;
      password: string;
      defaultCurrency?: UserSummary['defaultCurrency'];
    };

    const existing = await UserModel.findOne({ email }).select('_id').lean();
    if (existing) {
      throw new AppError('An account with this email already exists.', 409, 'EMAIL_EXISTS');
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await UserModel.create({
      name,
      email,
      passwordHash,
      defaultCurrency: defaultCurrency ?? 'INR',
    });

    const token = signAuthToken(String(user._id));

    res.status(201).json({
      success: true,
      data: {
        token,
        user: toUserSummary(user),
      },
    });
  },
);

authRouter.post(
  '/login',
  authLimiter,
  validateBody(loginSchema),
  async (req, res: Response<ApiSuccess<AuthResponse>>) => {
    const { email, password } = req.body as { email: string; password: string };

    const user = await UserModel.findOne({ email }).select('+passwordHash');
    if (!user) {
      throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
    }

    const matches = await bcrypt.compare(password, user.passwordHash);
    if (!matches) {
      throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
    }

    const token = signAuthToken(String(user._id));

    res.status(200).json({
      success: true,
      data: {
        token,
        user: toUserSummary(user),
      },
    });
  },
);

authRouter.get(
  '/me',
  requireAuth,
  async (req: AuthRequest, res: Response<ApiSuccess<UserSummary>>) => {
    if (!req.user) {
      throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
    }
    res.status(200).json({
      success: true,
      data: toUserSummary(req.user),
    });
  },
);

authRouter.patch(
  '/me',
  requireAuth,
  validateBody(updateProfileSchema),
  async (req: AuthRequest, res: Response<ApiSuccess<UserSummary>>) => {
    if (!req.user) {
      throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
    }

    const { name, defaultCurrency, upiId } = req.body as {
      name?: string;
      defaultCurrency?: UserSummary['defaultCurrency'];
      upiId?: string;
    };

    const user = await UserModel.findById(req.user.id);
    if (!user) {
      throw new AppError('Account not found.', 404, 'NOT_FOUND');
    }

    if (name !== undefined) user.name = name;
    if (defaultCurrency !== undefined) user.defaultCurrency = defaultCurrency;
    if (upiId !== undefined) user.upiId = upiId;
    await user.save();

    res.status(200).json({
      success: true,
      data: toUserSummary(user),
    });
  },
);

authRouter.post(
  '/change-password',
  requireAuth,
  validateBody(changePasswordSchema),
  async (req: AuthRequest, res: Response<ApiSuccess<{ changed: true }>>) => {
    if (!req.user) {
      throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
    }
    assertNotDemoRestricted(req.user, 'Changing password');

    const { currentPassword, newPassword } = req.body as {
      currentPassword: string;
      newPassword: string;
    };

    const user = await UserModel.findById(req.user.id).select('+passwordHash');
    if (!user) {
      throw new AppError('Account not found.', 404, 'NOT_FOUND');
    }

    const matches = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!matches) {
      throw new AppError('Current password is incorrect.', 400, 'INVALID_PASSWORD');
    }

    user.passwordHash = await bcrypt.hash(newPassword, 10);
    await user.save();

    res.status(200).json({
      success: true,
      data: { changed: true },
    });
  },
);
