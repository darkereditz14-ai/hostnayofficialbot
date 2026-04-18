import { GuildMember } from 'discord.js';
import { prisma } from '../../database/client';
import { env } from '../../config';
import { createLogger } from '../../logging';

const log = createLogger('raid-guard');
const joinTimestamps: number[] = [];

export async function checkRaid(member: GuildMember): Promise<void> {
  const config = await prisma.raidConfig.findUnique({
    where: { guildId: env.GUILD_ID },
  });
  if (!config?.enabled) return;

  const now = Date.now();
  const windowMs = config.joinWindowSecs * 1000;

  // Clean old entries and push new
  const recentJoins = joinTimestamps.filter((t) => now - t < windowMs);
  recentJoins.push(now);
  joinTimestamps.length = 0;
  joinTimestamps.push(...recentJoins);

  if (recentJoins.length >= config.joinThreshold && !config.active) {
    log.warn(`Raid detected: ${recentJoins.length} joins in ${config.joinWindowSecs}s`);
    await activateRaidMode(member.guild.id);

    if (config.alertChannelId) {
      const alertChannel = member.guild.channels.cache.get(config.alertChannelId) as any;
      if (alertChannel?.isTextBased()) {
        await alertChannel.send({
          content: `🚨 **Raid detected!** ${recentJoins.length} users joined in ${config.joinWindowSecs}s. Raid mode activated. <@${env.OWNER_ID}>`,
        }).catch(() => {});
      }
    }
  }
}

async function activateRaidMode(guildId: string): Promise<void> {
  await prisma.raidConfig.update({
    where: { guildId },
    data: { active: true, triggeredAt: new Date() },
  });
  await prisma.guildSettings.update({
    where: { guildId },
    data: { raidMode: true },
  });
}
