import type { NextFunction, Request, Response } from 'express';
import type { ZodType } from 'zod';
import { AppError } from '../utils/AppError.js';

export function validateBody<T>(schema: ZodType<T>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const issues = result.error.issues.map((issue) => ({
        field: issue.path.join('.') || 'body',
        message: issue.message,
      }));
      next(
        new AppError(
          issues[0]?.message ?? 'Invalid request payload.',
          400,
          'VALIDATION_ERROR',
          issues,
        ),
      );
      return;
    }
    req.body = result.data;
    next();
  };
}
