import { Guild, TextChannel, PermissionFlagsBits, ChannelType } from 'discord.js';
import { prisma } from '../../database/client';
import { getBrandSettings, getGuildSettings } from '../settings';
import { buildEmbed, primaryButton, dangerButton, secondaryButton, row } from '../../utils/builders';
import { env } from '../../config';
import { EMOJI } from '../../config/defaults';
import { createLogger } from '../../logging';

const log = createLogger('ticket-service');

export async function createTicket(
  guild: Guild,
  userId: string,
  dbUserId: string,
  categoryId: string,
  formData: Record<string, string>,
): Promise<{ channelId: string; ticketNumber: number }> {
  const brand = await getBrandSettings();
  const category = await prisma.ticketCategory.findUnique({ where: { id: categoryId } });
  if (!category) throw new Error('Invalid ticket category');

  // Get ticket count for this guild
  const count = await prisma.ticket.count({ where: { guildId: guild.id } });
  const ticketNumber = count + 1;

  // Create channel
  const channelName = `ticket-${ticketNumber.toString().padStart(4, '0')}`;
  const staffRoleTemplate = await prisma.roleTemplate.findFirst({
    where: { guildId: guild.id, type: 'staff' },
  });

  const channel = await guild.channels.create({
    name: channelName,
    type: ChannelType.GuildText,
    permissionOverwrites: [
      { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
      { id: userId, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages] },
      ...(staffRoleTemplate?.roleId
        ? [{ id: staffRoleTemplate.roleId, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages] }]
        : []),
    ],
  }) as TextChannel;

  // Build ticket embed
  const embed = buildEmbed(brand, {
    title: `${EMOJI.TICKET} Ticket #${ticketNumber} — ${category.name}`,
    description: [
      `**Opened by:** <@${userId}>`,
      `**Category:** ${category.name}`,
      `**Priority:** ${category.priority}`,
      formData.subject ? `**Subject:** ${formData.subject}` : '',
      formData.serviceId ? `**Service ID:** \`${formData.serviceId}\`` : '',
      formData.invoiceId ? `**Invoice ID:** \`${formData.invoiceId}\`` : '',
      formData.details ? `\n**Details:**\n${formData.details}` : '',
    ].filter(Boolean).join('\n'),
    color: 0x1565c0,
    timestamp: true,
  });

  const buttons = row(
    primaryButton('ticket:claim', 'Claim Ticket', EMOJI.STAFF),
    dangerButton('ticket:close', 'Close Ticket', '🔒'),
    secondaryButton('ticket:transcript', 'Transcript', '📋'),
  );

  const msg = await channel.send({ embeds: [embed], components: [buttons] });
  await msg.pin().catch(() => {});

  // Create DB record
  const ticket = await prisma.ticket.create({
    data: {
      ticketNumber,
      channelId: channel.id,
      guildId: guild.id,
      ownerId: dbUserId,
      categoryId,
      priority: category.priority,
      subject: formData.subject,
      serviceId: formData.serviceId,
    },
  });

  return { channelId: channel.id, ticketNumber };
}

export async function closeTicket(
  guild: Guild,
  channelId: string,
  closedBy: string,
  reason?: string,
): Promise<void> {
  const ticket = await prisma.ticket.findUnique({ where: { channelId } });
  if (!ticket || ticket.status === 'CLOSED') return;

  await prisma.ticket.update({
    where: { id: ticket.id },
    data: { status: 'CLOSED', closedAt: new Date(), closedBy },
  });

  const channel = guild.channels.cache.get(channelId) as TextChannel | undefined;
  if (channel) {
    const brand = await getBrandSettings();
    const embed = buildEmbed(brand, {
      title: `${EMOJI.FAILED} Ticket Closed`,
      description: `This ticket has been closed by <@${closedBy}>${reason ? `\nReason: ${reason}` : ''}`,
      color: 0xb71c1c,
      timestamp: true,
    });

    const reopenBtn = row(
      secondaryButton('ticket:reopen', 'Reopen Ticket', '🔓'),
    );

    await channel.send({ embeds: [embed], components: [reopenBtn] });

    // Archive: remove user permissions
    const ticket2 = await prisma.ticket.findUnique({ where: { channelId } });
    if (ticket2) {
      const owner = await prisma.user.findUnique({ where: { id: ticket2.ownerId } });
      if (owner) {
        await channel.permissionOverwrites.edit(owner.discordId, {
          SendMessages: false,
        }).catch(() => {});
      }
    }
  }
}

export async function claimTicket(channelId: string, staffDbId: string): Promise<void> {
  const ticket = await prisma.ticket.findUnique({ where: { channelId } });
  if (!ticket) return;

  await prisma.ticket.update({
    where: { id: ticket.id },
    data: { claimedBy: staffDbId, status: 'CLAIMED', firstResponseAt: new Date() },
  });
}
