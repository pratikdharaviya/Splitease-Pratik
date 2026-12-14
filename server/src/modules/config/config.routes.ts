import type { ApiSuccess, PublicAppConfig } from '@spliteasy/shared';
import { Router, type Response } from 'express';
import { env } from '../../config/env.js';

export const configRouter = Router();

configRouter.get('/', (_req, res: Response<ApiSuccess<PublicAppConfig>>) => {
  res.status(200).json({
    success: true,
    data: {
      demoMode: env.DEMO_MODE,
      demoEmail: env.DEMO_MODE ? env.DEMO_ACCOUNT_EMAIL : null,
      contactEmail: env.CONTACT_EMAIL,
      contactUrl: env.CONTACT_URL,
      limits: {
        maxGroups: env.DEMO_MAX_GROUPS,
        maxExpensesPerGroup: env.DEMO_MAX_EXPENSES_PER_GROUP,
      },
    },
  });
});
