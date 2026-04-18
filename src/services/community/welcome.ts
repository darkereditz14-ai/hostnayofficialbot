import { GuildMember, TextChannel } from 'discord.js';
import { prisma } from '../../database/client';
import { getGuildSettings, getBrandSettings } from '../settings';
import { findOrCreateUser } from '../../repositories/user.repository';
import { buildEmbed } from '../../utils/builders';
import { env } from '../../config';
import { createLogger } from '../../logging';

const log = createLogger('welcome');

export async function handleMemberJoin(member: GuildMember): Promise<void> {
  // Create user record
  await findOrCreateUser(
    member.id,
    member.user.username,
    member.user.displayAvatarURL(),
  );

  // Auto-role assignment
  await assignAutoRoles(member);

  // Bot role detection
  if (member.user.bot) {
    await assignBotRole(member);
    return;
  }

  // Verification setup if enabled
  await setupVerificationRole(member);
}

async function assignAutoRoles(member: GuildMember): Promise<void> {
  const config = await prisma.autoRoleConfig.findUnique({
    where: { guildId: env.GUILD_ID },
  });
  if (!config) return;

  if (!member.user.bot && config.humanRoleId) {
    await member.roles.add(config.humanRoleId).catch(() => {});
  }
}

async function assignBotRole(member: GuildMember): Promise<void> {
  const config = await prisma.autoRoleConfig.findUnique({
    where: { guildId: env.GUILD_ID },
  });
  if (config?.botRoleId) {
    await member.roles.add(config.botRoleId).catch(() => {});
  }
}

async function setupVerificationRole(member: GuildMember): Promise<void> {
  const verifyConfig = await prisma.verificationConfig.findUnique({
    where: { guildId: env.GUILD_ID },
  });
  if (!verifyConfig?.enabled) return;

  if (verifyConfig.unverifiedRoleId) {
    await member.roles.add(verifyConfig.unverifiedRoleId).catch(() => {});
  }

  // Create verification record
  const user = await prisma.user.findUnique({ where: { discordId: member.id } });
  if (user) {
    await prisma.verificationRecord.upsert({
      where: { userId: user.id },
      create: { userId: user.id, guildId: env.GUILD_ID, verified: false },
      update: {},
    });
  }
}
