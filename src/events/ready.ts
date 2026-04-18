import { Events, ActivityType } from 'discord.js';
import { HoshnayClient } from '../core/client';
import { connectDatabase } from '../database/client';
import { getGuildSettings } from '../services/settings';
import { createLogger } from '../logging';
import { env } from '../config';

const log = createLogger('event:ready');

export default {
  name: Events.ClientReady,
  once: true,
  async execute(client: HoshnayClient) {
    log.info(`✅ Logged in as ${client.user?.tag}`);
    log.info(`📡 Serving guild: ${env.GUILD_ID}`);
    log.info(`📦 Slash commands loaded: ${client.slashCommands.size}`);
    log.info(`📌 Prefix commands loaded: ${client.prefixCommands.size}`);

    // Ensure guild settings exist
    await getGuildSettings();

    // Deploy slash commands on startup in development
    if (env.NODE_ENV === 'development') {
      await client.deployCommands();
    }

    // Set bot presence
    client.user?.setPresence({
      activities: [{ name: 'Hostnay Hosting', type: ActivityType.Watching }],
      status: 'online',
    });

    log.info('🚀 Hostnay Bot is ready!');
  },
};
