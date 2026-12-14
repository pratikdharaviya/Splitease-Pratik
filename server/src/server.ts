import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { env } from './config/env.js';

async function startServer(): Promise<void> {
  try {
    await connectDatabase(env.MONGO_URI);
    console.log('MongoDB connected.');
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(
      `\nCould not connect to MongoDB.\nReason: ${message}\n\nCheck MONGO_URI in server/.env (use a MongoDB Atlas URI or make sure local MongoDB is running).\n`,
    );
    process.exit(1);
  }

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    console.log(`SplitEasy API running on http://localhost:${env.PORT}`);
  });

  const shutdown = (signal: string) => {
    console.log(`\n${signal} received. Closing server...`);
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

void startServer();
