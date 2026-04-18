import { Queue, Worker, Job } from 'bullmq';
import IORedis from 'ioredis';
import { env } from '../../config';
import { createLogger } from '../../logging';
import { getServicesExpiringSoon, performServiceAction } from '../hosting/hosting.service';
import { prisma } from '../../database/client';
import { DEFAULTS } from '../../config/defaults';

const log = createLogger('jobs');

let connection: IORedis;
const queues = new Map<string, Queue>();
const workers: Worker[] = [];

export function getRedis(): IORedis {
  if (!connection) {
    connection = new IORedis(env.REDIS_URL, { maxRetriesPerRequest: null });
  }
  return connection;
}

export function getQueue(name: string): Queue {
  if (!queues.has(name)) {
    queues.set(name, new Queue(name, { connection: getRedis() }));
  }
  return queues.get(name)!;
}

// ─── Queue Names ──────────────────────────────────────────────────────────────

export const QUEUES = {
  REMINDERS: 'reminders',
  SERVICE_EXPIRY: 'service-expiry',
  INVOICE_REMINDERS: 'invoice-reminders',
  GIVEAWAY_END: 'giveaway-end',
  LOYALTY_RECALC: 'loyalty-recalc',
} as const;

// ─── Schedule Recurring Jobs ──────────────────────────────────────────────────

export async function scheduleRecurringJobs(): Promise<void> {
  const serviceExpiryQueue = getQueue(QUEUES.SERVICE_EXPIRY);
  const invoiceQueue = getQueue(QUEUES.INVOICE_REMINDERS);

  // Service expiry check every hour
  await serviceExpiryQueue.upsertJobScheduler('hourly-service-check', {
    every: 60 * 60 * 1000,
  }, {
    name: 'check-expiring-services',
    data: {},
  });

  // Invoice reminder every 6 hours
  await invoiceQueue.upsertJobScheduler('invoice-reminder-check', {
    every: 6 * 60 * 60 * 1000,
  }, {
    name: 'check-pending-invoices',
    data: {},
  });

  log.info('Recurring jobs scheduled');
}

// ─── Workers ──────────────────────────────────────────────────────────────────

export function startWorkers(discordClient?: any): void {
  // Service expiry worker
  const serviceWorker = new Worker(
    QUEUES.SERVICE_EXPIRY,
    async (job: Job) => {
      if (job.name === 'check-expiring-services') {
        await handleServiceExpiryCheck(discordClient);
      }
    },
    { connection: getRedis() },
  );

  serviceWorker.on('failed', (job, err) => {
    log.error(err, `Job failed: ${job?.name}`);
  });

  workers.push(serviceWorker);

  // Invoice reminder worker
  const invoiceWorker = new Worker(
    QUEUES.INVOICE_REMINDERS,
    async (job: Job) => {
      if (job.name === 'check-pending-invoices') {
        await handleInvoiceReminderCheck(discordClient);
      }
    },
    { connection: getRedis() },
  );

  workers.push(invoiceWorker);

  log.info('Job workers started');
}

async function handleServiceExpiryCheck(client: any): Promise<void> {
  for (const days of DEFAULTS.SERVICE_REMINDER_DAYS) {
    const expiring = await getServicesExpiringSoon(days);
    for (const service of expiring) {
      try {
        // DM user with renewal reminder
        if (client) {
          const user = await client.users.fetch(service.user.discordId).catch(() => null);
          if (user) {
            await user.send({
              content: `⚠️ Your service **${service.planName}** (ID: \`${service.serviceId}\`) expires in **${days} day(s)**. Please renew to avoid suspension.`,
            }).catch(() => {});
          }
        }

        // Mark reminder sent
        await prisma.service.update({
          where: { id: service.id },
          data: { reminderSent: true },
        });

        // Record reminder
        await prisma.reminder.create({
          data: {
            guildId: env.GUILD_ID,
            type: 'SERVICE_EXPIRY',
            targetId: service.id,
            targetType: 'service',
            userId: service.user.discordId,
            scheduledAt: new Date(),
            sentAt: new Date(),
            status: 'SENT',
            metadata: { days },
          },
        });
      } catch (err) {
        log.error(err, `Failed to send expiry reminder for service ${service.serviceId}`);
      }
    }
  }

  // Auto-suspend expired services
  const expired = await prisma.service.findMany({
    where: {
      status: 'ACTIVE',
      expiresAt: { lt: new Date() },
    },
    include: { user: true },
  });

  for (const service of expired) {
    try {
      await performServiceAction(service.id, 'suspend', 'system', 'Service expired');
      log.info(`Auto-suspended expired service ${service.serviceId}`);
    } catch (err) {
      log.error(err, `Failed to auto-suspend service ${service.serviceId}`);
    }
  }
}

async function handleInvoiceReminderCheck(client: any): Promise<void> {
  const pendingInvoices = await prisma.invoice.findMany({
    where: {
      status: 'PENDING',
      dueDate: { lt: new Date() },
    },
    include: { user: true },
  });

  for (const invoice of pendingInvoices) {
    try {
      if (client) {
        const user = await client.users.fetch(invoice.user.discordId).catch(() => null);
        if (user) {
          await user.send({
            content: `⚠️ Invoice **#${invoice.invoiceNumber}** for **${invoice.totalAmount} ${invoice.currency}** is overdue. Please submit payment proof or contact support.`,
          }).catch(() => {});
        }
      }
    } catch (err) {
      log.error(err, `Failed to send invoice reminder ${invoice.invoiceNumber}`);
    }
  }
}

export async function scheduleOneOffReminder(
  type: string,
  targetId: string,
  targetType: string,
  scheduledAt: Date,
  data: Record<string, unknown>,
): Promise<void> {
  const queue = getQueue(QUEUES.REMINDERS);
  const delay = scheduledAt.getTime() - Date.now();
  if (delay <= 0) return;

  await queue.add(type, { targetId, targetType, ...data }, { delay });
  await prisma.reminder.create({
    data: {
      guildId: env.GUILD_ID,
      type: type as any,
      targetId,
      targetType,
      scheduledAt,
      status: 'PENDING',
      metadata: data as any,
    },
  });
}

export async function shutdownJobs(): Promise<void> {
  await Promise.all(workers.map((w) => w.close()));
  await Promise.all([...queues.values()].map((q) => q.close()));
  if (connection) await connection.quit();
  log.info('Job system shut down');
}
