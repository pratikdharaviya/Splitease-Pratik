import type { ApiSuccess, HealthStatus } from '@spliteasy/shared';
import cors from 'cors';
import express, { type Express, type Response } from 'express';
import helmet from 'helmet';
import { getDatabaseStatus } from './config/db.js';
import { allowedCorsOrigins, env } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import { notFound } from './middleware/notFound.js';
import { activityRouter } from './modules/activity/activity.routes.js';
import { analyticsRouter } from './modules/analytics/analytics.routes.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { configRouter } from './modules/config/config.routes.js';
import { dashboardRouter } from './modules/dashboard/dashboard.routes.js';
import { expensesRouter } from './modules/expenses/expenses.routes.js';
import { friendsRouter } from './modules/friends/friends.routes.js';
import { groupsRouter } from './modules/groups/groups.routes.js';
import { notificationsRouter } from './modules/notifications/notifications.routes.js';
import { publicRouter } from './modules/public/public.routes.js';
import { recurringRouter } from './modules/recurring/recurring.routes.js';
import { settlementsRouter } from './modules/settlements/settlements.routes.js';

export function createApp(): Express {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(
    cors({
      origin: allowedCorsOrigins.length === 1 ? allowedCorsOrigins[0] : allowedCorsOrigins,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));

  app.use('/api/config', configRouter);

  app.get('/api/health', (_req, res: Response<ApiSuccess<HealthStatus>>) => {
    const database = getDatabaseStatus();
    const isConnected = database === 'connected';

    res.status(200).json({
      success: true,
      data: {
        status: isConnected ? 'ok' : 'degraded',
        service: 'spliteasy-api',
        environment: env.NODE_ENV,
        database,
        timestamp: new Date().toISOString(),
      },
    });
  });

  app.use('/api/public', publicRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/dashboard', dashboardRouter);
  app.use('/api/friends', friendsRouter);
  app.use('/api/activity', activityRouter);
  app.use('/api/analytics', analyticsRouter);
  app.use('/api/notifications', notificationsRouter);
  app.use('/api/groups', groupsRouter);
  app.use('/api', expensesRouter);
  app.use('/api', settlementsRouter);
  app.use('/api', recurringRouter);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
