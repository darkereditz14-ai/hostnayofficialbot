import { Events, Message } from 'discord.js';
import { HoshnayClient } from '../core/client';
import { handlePrefixMessage } from '../core/prefix-handler';
import { trackMessage } from '../services/community/message-tracker';
import { runAutomod } from '../services/automod/automod.service';

export default {
  name: Events.MessageCreate,
  async execute(message: Message) {
    const client = message.client as HoshnayClient;

    // Run automod first (non-bot, in guild)
    if (!message.author.bot && message.guild) {
      await runAutomod(message).catch(() => {});
    }

    // Track messages for XP / rewards (non-bot, in guild)
    if (!message.author.bot && message.guild) {
      await trackMessage(message).catch(() => {});
    }

    // Handle prefix commands
    await handlePrefixMessage(message, client);
  },
};
