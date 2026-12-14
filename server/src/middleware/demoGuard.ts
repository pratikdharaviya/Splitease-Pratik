import { env } from '../config/env.js';
import type { AuthenticatedUser } from './auth.js';
import { AppError } from '../utils/AppError.js';

export function isDemoRestricted(user?: AuthenticatedUser): boolean {
  return Boolean(env.DEMO_MODE || user?.isDemo);
}

export function assertNotDemoRestricted(
  user: AuthenticatedUser | undefined,
  feature: string,
): void {
  if (isDemoRestricted(user)) {
    throw new AppError(
      `${feature} is disabled in preview/demo mode. Contact us for full production access.`,
      403,
      'DEMO_RESTRICTED',
    );
  }
}
