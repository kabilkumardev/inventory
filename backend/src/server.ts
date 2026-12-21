import { app } from './app';
import { env } from './config/env';
import { sequelize } from './models';
import { seedDesktopDatabase } from './desktopSeed';

async function start() {
  try {
    await sequelize.authenticate();
    if (env.DB_DIALECT === 'sqlite') {
      await sequelize.sync();
      await seedDesktopDatabase();
    }
    console.log('Database connected');
  } catch (err) {
    console.error('Unable to connect to the database:', err);
    process.exit(1);
  }

  const server = app.listen(env.PORT, () => {
    console.log(`Vallalar Fast Fashion API running on http://localhost:${env.PORT}/api/v1 (${env.NODE_ENV})`);
  });

  const shutdown = (signal: string) => {
    console.log(`${signal} received, shutting down...`);
    server.close(async () => {
      await sequelize.close();
      process.exit(0);
    });
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start();
