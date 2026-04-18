import { PrismaClient } from '@prisma/client';
import { createLogger } from '../logging';

const log = createLogger('database');

declare global {
  // eslint-disable-next-line no-var
  var __prisma: PrismaClient | undefined;
}

function createPrismaClient(): PrismaClient {
  return new PrismaClient({
    log: [
      { emit: 'event', level: 'error' },
      { emit: 'event', level: 'warn' },
    ],
  });
}

// Singleton to avoid multiple connections in dev hot-reload
export const prisma = globalThis.__prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== 'production') {
  globalThis.__prisma = prisma;
}

prisma.$on('error' as never, (e: unknown) => {
  log.error(e, 'Prisma error');
});

prisma.$on('warn' as never, (e: unknown) => {
  log.warn(e, 'Prisma warning');
});

export async function connectDatabase(): Promise<void> {
  try {
    await prisma.$connect();
    log.info('Database connected successfully.');
  } catch (err) {
    log.error(err, 'Failed to connect to database');
    process.exit(1);
  }
}

export async function disconnectDatabase(): Promise<void> {
  await prisma.$disconnect();
  log.info('Database disconnected.');
}
