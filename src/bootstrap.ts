import { join } from 'path';
import { HoshnayClient } from './core/client';
import { loadSlashCommands, loadPrefixCommands, loadEvents } from './core/command-handler';
import { connectDatabase } from './database/client';
import { scheduleRecurringJobs, startWorkers } from './jobs/job-queue';
import { getGuildSettings } from './services/settings';
import { cacheGuildInvites } from './services/community/invite-tracker';
import { createLogger } from './logging';
import { env } from './config';

const log = createLogger('bootstrap');

export async function bootstrap(): Promise<HoshnayClient> {
  log.info('🔄 Starting Hostnay Bot...');

  // 1. Connect database
  await connectDatabase();

  // 2. Create Discord client
  const client = new HoshnayClient();

  // 3. Load commands
  const commandsDir = join(__dirname, 'commands');
  await loadSlashCommands(client, commandsDir);
  await loadPrefixCommands(client, commandsDir);
  log.info(`Loaded ${client.slashCommands.size} slash commands, ${client.prefixCommands.size} prefix commands`);

  // 4. Load events
  const eventsDir = join(__dirname, 'events');
  await loadEvents(client, eventsDir);

  // 5. When client is ready, cache invites and start jobs
  client.once('ready', async () => {
    const guild = client.guilds.cache.get(env.GUILD_ID);
    if (guild) {
      await cacheGuildInvites(guild).catch(() => {});
    }

    // Start BullMQ workers
    try {
      await scheduleRecurringJobs();
      startWorkers(client);
    } catch (err) {
      log.warn(err, 'Failed to start job queue — Redis may not be available. Continuing without jobs.');
    }
  });

  // 6. Login
  await client.login(env.DISCORD_TOKEN);

  // 7. Graceful shutdown
  const shutdown = async (signal: string) => {
    log.info(`Received ${signal} — shutting down gracefully...`);
    const { shutdownJobs } = await import('./jobs/job-queue');
    await shutdownJobs().catch(() => {});
    client.destroy();
    process.exit(0);
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('uncaughtException', (err) => {
    log.error(err, 'Uncaught exception');
  });
  process.on('unhandledRejection', (reason) => {
    log.error(reason, 'Unhandled rejection');
  });

  return client;
}
