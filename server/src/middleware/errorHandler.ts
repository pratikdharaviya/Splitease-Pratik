import type { ApiError } from '@spliteasy/shared';
import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

interface MongoDuplicateError {
  code?: number;
  keyPattern?: Record<string, unknown>;
}

export function errorHandler(
  err: Error,
  _req: Request,
  res: Response<ApiError>,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      error: {
        message: err.message,
        code: err.code,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
    });
    return;
  }

  if (err instanceof mongoose.Error.CastError) {
    res.status(400).json({
      success: false,
      error: {
        message: `Invalid identifier for ${err.path}.`,
        code: 'INVALID_ID',
      },
    });
    return;
  }

  if (err instanceof mongoose.Error.ValidationError) {
    const details = Object.values(err.errors).map((e) => e.message);
    res.status(400).json({
      success: false,
      error: {
        message: details[0] ?? 'Validation failed.',
        code: 'VALIDATION_ERROR',
        details,
      },
    });
    return;
  }

  const mongoErr = err as MongoDuplicateError;
  if (mongoErr.code === 11000) {
    const field = Object.keys(mongoErr.keyPattern ?? {})[0] ?? 'record';
    res.status(409).json({
      success: false,
      error: {
        message: `A record with this ${field} already exists.`,
        code: 'CONFLICT',
      },
    });
    return;
  }

  console.error('Unhandled error:', err);

  res.status(500).json({
    success: false,
    error: {
      message: env.NODE_ENV === 'production' ? 'Internal server error' : err.message,
      code: 'INTERNAL_ERROR',
    },
  });
}
