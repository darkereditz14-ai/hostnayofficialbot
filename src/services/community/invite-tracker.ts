import { GuildMember, Guild } from 'discord.js';
import { prisma } from '../../database/client';
import { env } from '../../config';
import { createLogger } from '../../logging';

const log = createLogger('invite-tracker');
let cachedInvites = new Map<string, number>(); // code -> uses

export async function cacheGuildInvites(guild: Guild): Promise<void> {
  try {
    const invites = await guild.invites.fetch();
    cachedInvites.clear();
    invites.forEach((invite) => {
      if (invite.code) cachedInvites.set(invite.code, invite.uses ?? 0);
    });
  } catch (err) {
    log.warn(err, 'Failed to cache guild invites');
  }
}

export async function trackInvite(member: GuildMember): Promise<void> {
  if (member.user.bot) return;

  try {
    const currentInvites = await member.guild.invites.fetch();
    let usedInviteCode: string | null = null;
    let inviterId: string | null = null;

    currentInvites.forEach((invite) => {
      const prev = cachedInvites.get(invite.code) ?? 0;
      if ((invite.uses ?? 0) > prev && invite.inviter) {
        usedInviteCode = invite.code;
        inviterId = invite.inviter.id;
      }
    });

    // Update cache
    currentInvites.forEach((inv) => cachedInvites.set(inv.code, inv.uses ?? 0));

    if (!inviterId || !usedInviteCode) return;

    const inviter = await prisma.user.findUnique({ where: { discordId: inviterId } });
    if (!inviter) return;

    const accountAge = Math.floor(
      (Date.now() - member.user.createdTimestamp) / (1000 * 60 * 60 * 24),
    );

    await prisma.inviteRecord.create({
      data: {
        guildId: env.GUILD_ID,
        inviterId: inviterId,
        inviteeId: member.id,
        inviteCode: usedInviteCode,
        accountAge,
        isValid: false, // validated after minimum stay period
      },
    });

    // Update inviter stats
    await prisma.inviteStats.upsert({
      where: { userId: inviter.id },
      create: {
        userId: inviter.id,
        guildId: env.GUILD_ID,
        totalInvites: 1,
        lastInviteAt: new Date(),
      },
      update: {
        totalInvites: { increment: 1 },
        lastInviteAt: new Date(),
      },
    });
  } catch (err) {
    log.error(err, 'Error tracking invite for member join');
  }
}

export async function updateInviteOnLeave(discordId: string, guildId: string): Promise<void> {
  // Mark invite as left (for fake invite detection)
  await prisma.inviteRecord.updateMany({
    where: { inviteeId: discordId, guildId, leftAt: null },
    data: { leftAt: new Date(), isValid: false },
  });
}
