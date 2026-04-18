import { Message } from 'discord.js';
import { prisma } from '../../database/client';
import { isModuleEnabled } from '../settings';
import { env } from '../../config';
import { createLogger } from '../../logging';

const log = createLogger('automod');

// Track spam per user: userId -> [timestamps]
const spamTracker = new Map<string, number[]>();
const duplicateTracker = new Map<string, string>(); // userId -> last message content

export async function runAutomod(message: Message): Promise<void> {
  if (!message.guild || message.author.bot) return;
  if (!(await isModuleEnabled('automod'))) return;

  const config = await prisma.automodConfig.findUnique({
    where: { guildId: env.GUILD_ID },
  });
  if (!config?.enabled) return;

  // Skip whitelisted channels/roles
  if (config.whitelistChannels.includes(message.channelId)) return;
  const memberRoles = message.member?.roles.cache.map((r) => r.id) ?? [];
  if (config.whitelistRoles.some((id) => memberRoles.includes(id))) return;

  const violations: string[] = [];

  // Anti-spam
  if (config.antiSpam) {
    const now = Date.now();
    const history = spamTracker.get(message.author.id) ?? [];
    const windowMs = config.spamWindow * 1000;
    const recent = history.filter((t) => now - t < windowMs);
    recent.push(now);
    spamTracker.set(message.author.id, recent);
    if (recent.length > config.spamThreshold) violations.push('spam');
  }

  // Anti-duplicate
  if (config.antiDuplicate) {
    const lastMsg = duplicateTracker.get(message.author.id);
    if (lastMsg && lastMsg === message.content && message.content.length > 10) {
      violations.push('duplicate');
    }
    duplicateTracker.set(message.author.id, message.content);
  }

  // Anti-caps abuse
  if (config.antiCapsAbuse && message.content.length > 10) {
    const upperCount = message.content.replace(/[^A-Za-z]/g, '').split('').filter((c) => c === c.toUpperCase()).length;
    const totalAlpha = message.content.replace(/[^A-Za-z]/g, '').length;
    if (totalAlpha > 0 && (upperCount / totalAlpha) * 100 > config.capsThreshold) {
      violations.push('caps_abuse');
    }
  }

  // Anti-invite links
  if (config.antiInviteLink) {
    if (/discord\.gg\/|discord\.com\/invite\//i.test(message.content)) {
      violations.push('invite_link');
    }
  }

  // Anti-bad-words
  if (config.antiBadWords && config.badWords.length > 0) {
    const lower = message.content.toLowerCase();
    if (config.badWords.some((word) => lower.includes(word))) {
      violations.push('bad_word');
    }
  }

  // Anti-mass-mention
  if (config.antiMassMention) {
    const mentionCount = (message.content.match(/<@[!&]?\d+>/g) ?? []).length;
    if (mentionCount > config.mentionThreshold) {
      violations.push('mass_mention');
    }
  }

  if (!violations.length) return;

  // Take action
  const violation = violations[0];
  log.info(`Automod triggered: ${violation} for ${message.author.id} in ${message.channelId}`);

  try {
    await message.delete().catch(() => {});

    // Log action
    await prisma.automodAction.create({
      data: {
        guildId: env.GUILD_ID,
        userId: message.author.id,
        type: violation,
        action: config.warnBeforeMute ? 'warn' : 'timeout',
        messageId: message.id,
        channelId: message.channelId,
        content: message.content.slice(0, 500),
      },
    });

    if (config.warnBeforeMute) {
      await message.channel.send({
        content: `<@${message.author.id}> ⚠️ Your message was removed for **${violation.replace('_', ' ')}**.`,
      }).then((m) => setTimeout(() => m.delete().catch(() => {}), 5000));
    } else {
      await message.member?.timeout(config.muteMinutes * 60 * 1000, `Automod: ${violation}`).catch(() => {});
    }
  } catch (err) {
    log.error(err, 'Automod action failed');
  }
}
