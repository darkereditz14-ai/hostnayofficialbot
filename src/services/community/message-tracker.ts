import { Message } from 'discord.js';
import { prisma } from '../../database/client';
import { DEFAULTS } from '../../config/defaults';
import { isModuleEnabled } from '../settings';
import { createLogger } from '../../logging';
import { env } from '../../config';

const log = createLogger('message-tracker');
const recentMessages = new Map<string, number[]>(); // userId -> timestamps

export async function trackMessage(message: Message): Promise<void> {
  if (!message.guild || message.author.bot) return;
  if (!(await isModuleEnabled('message_tracking'))) return;

  const userId = message.author.id;
  const content = message.content;

  // Anti-abuse checks
  if (content.length < DEFAULTS.MSG_MIN_LENGTH) return;
  if (isSpam(userId)) return;
  if (isRepeatedText(content)) return;
  if (isBotCommand(content)) return;

  // Find or create user
  const user = await prisma.user.findUnique({ where: { discordId: userId } });
  if (!user) return;

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    const stats = await tx.messageStats.upsert({
      where: { userId: user.id },
      create: {
        userId: user.id,
        guildId: env.GUILD_ID,
        totalMessages: 1,
        validMessages: 1,
        lastMessageAt: now,
      },
      update: {
        totalMessages: { increment: 1 },
        validMessages: { increment: 1 },
        lastMessageAt: now,
      },
    });

    // XP
    await tx.levelRecord.upsert({
      where: { userId: user.id },
      create: { userId: user.id, guildId: env.GUILD_ID, xp: DEFAULTS.XP_PER_MESSAGE, level: 0 },
      update: { xp: { increment: DEFAULTS.XP_PER_MESSAGE } },
    });
  });
}

function isSpam(userId: string): boolean {
  const now = Date.now();
  const history = recentMessages.get(userId) ?? [];
  const windowMs = DEFAULTS.SPAM_WINDOW_SECS * 1000;
  const recent = history.filter((t) => now - t < windowMs);
  recent.push(now);
  recentMessages.set(userId, recent);
  return recent.length > DEFAULTS.SPAM_THRESHOLD;
}

function isRepeatedText(content: string): boolean {
  // Simple check: >60% of words are the same
  const words = content.toLowerCase().split(/\s+/);
  if (words.length < 3) return false;
  const unique = new Set(words);
  return unique.size / words.length < 0.4;
}

function isBotCommand(content: string): boolean {
  return content.startsWith('/') || content.startsWith('!') || content.startsWith(',');
}
