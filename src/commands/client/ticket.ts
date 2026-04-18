import { SlashCommandBuilder, ChatInputCommandInteraction } from 'discord.js';
import { SlashCommand, PrefixCommand } from '../../types';
import { prisma } from '../../database/client';
import { getBrandSettings } from '../../services/settings';
import { buildEmbed, errorEmbed, successEmbed } from '../../utils/builders';
import { EMOJI } from '../../config/defaults';
import { findOrCreateUser } from '../../repositories/user.repository';
import { env } from '../../config';

const command: SlashCommand = {
  data: new SlashCommandBuilder()
    .setName('ticket')
    .setDescription('Manage support tickets')
    .addSubcommand((sub) => sub.setName('open').setDescription('Open a new support ticket'))
    .addSubcommand((sub) => sub.setName('close').setDescription('Close this ticket'))
    .addSubcommand((sub) => sub.setName('reopen').setDescription('Reopen a closed ticket')),

  module: 'tickets',
  cooldown: 60,

  async execute(interaction: ChatInputCommandInteraction) {
    await interaction.deferReply({ ephemeral: true });
    const brand = await getBrandSettings();
    const sub = interaction.options.getSubcommand();
    const user = await findOrCreateUser(interaction.user.id, interaction.user.username);

    if (sub === 'open') {
      // Check for existing open ticket
      const existing = await prisma.ticket.findFirst({
        where: {
          ownerId: user.id,
          guildId: env.GUILD_ID,
          status: { in: ['OPEN', 'CLAIMED'] },
        },
      });

      if (existing) {
        await interaction.editReply({
          embeds: [errorEmbed(brand, `You already have an open ticket: <#${existing.channelId}>`)],
        });
        return;
      }

      // Get categories
      const categories = await prisma.ticketCategory.findMany({
        where: { guildId: env.GUILD_ID, isEnabled: true },
        orderBy: { sortOrder: 'asc' },
      });

      if (!categories.length) {
        await interaction.editReply({
          embeds: [errorEmbed(brand, 'No ticket categories are configured. Please contact an administrator.')],
        });
        return;
      }

      const {
        StringSelectMenuBuilder,
        StringSelectMenuOptionBuilder,
        ActionRowBuilder,
      } = await import('discord.js');

      const select = new StringSelectMenuBuilder()
        .setCustomId(`ticket:category:${interaction.user.id}`)
        .setPlaceholder('Select a support category...')
        .addOptions(
          categories.map((cat) =>
            new StringSelectMenuOptionBuilder()
              .setLabel(cat.name)
              .setValue(cat.id)
              .setDescription(cat.description ?? '')
              .setEmoji(cat.emoji ?? '🎫'),
          ),
        );

      const row = new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(select);

      await interaction.editReply({
        embeds: [
          buildEmbed(brand, {
            title: `${EMOJI.TICKET} Open a Ticket`,
            description: 'Please select the category that best describes your issue.',
          }),
        ],
        components: [row],
      });
    }

    if (sub === 'close') {
      const ticket = await prisma.ticket.findFirst({
        where: { channelId: interaction.channelId, status: { not: 'CLOSED' } },
      });

      if (!ticket) {
        await interaction.editReply({ embeds: [errorEmbed(brand, 'This channel is not an active ticket.')] });
        return;
      }

      const { closeTicket } = await import('../../services/tickets/ticket.service');
      await closeTicket(interaction.guild!, interaction.channelId, user.id);

      await interaction.editReply({ embeds: [successEmbed(brand, 'Ticket closed.')] });
    }

    if (sub === 'reopen') {
      const ticket = await prisma.ticket.findFirst({
        where: { channelId: interaction.channelId, status: 'CLOSED' },
      });

      if (!ticket) {
        await interaction.editReply({ embeds: [errorEmbed(brand, 'This channel does not have a closed ticket.')] });
        return;
      }

      await prisma.ticket.update({
        where: { id: ticket.id },
        data: { status: 'OPEN', closedAt: null, closedBy: null },
      });

      // Restore user permissions
      const owner = await prisma.user.findUnique({ where: { id: ticket.ownerId } });
      if (owner) {
        await interaction.channel?.permissionOverwrites.edit(owner.discordId, {
          SendMessages: true,
        }).catch(() => {});
      }

      await interaction.editReply({ embeds: [successEmbed(brand, 'Ticket reopened.')] });
    }
  },
};

export default command;

export const prefixCommand: PrefixCommand = {
  name: 'ticket',
  aliases: ['t'],
  description: 'Manage support tickets',
  async execute(message) {
    await message.reply('Use `/ticket open` to open a support ticket.');
  },
};
