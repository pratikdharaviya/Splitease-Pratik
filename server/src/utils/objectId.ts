import type { Request } from 'express';
import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import { AppError } from './AppError.js';

export function getObjectIdParam(req: Request, paramName: string): mongoose.Types.ObjectId {
  const raw = req.params[paramName];
  const value = Array.isArray(raw) ? raw[0] : raw;

  if (!value || !mongoose.isValidObjectId(value)) {
    throw new AppError(`Invalid ${paramName}.`, 400, 'INVALID_ID');
  }

  return new mongoose.Types.ObjectId(value);
}

export function toObjectId(value: string, label = 'identifier'): mongoose.Types.ObjectId {
  if (!mongoose.isValidObjectId(value)) {
    throw new AppError(`Invalid ${label}.`, 400, 'INVALID_ID');
  }
  return new mongoose.Types.ObjectId(value);
}

export function generateInviteCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = randomBytes(8);
  let code = '';
  for (let i = 0; i < 8; i += 1) {
    const byte = bytes[i] ?? 0;
    code += alphabet[byte % alphabet.length];
  }
  return code;
}
