import {
  SlashCommandBuilder,
  ChatInputCommandInteraction,
  PermissionFlagsBits,
  ChannelType,
} from 'discord.js';
import { SlashCommand, PrefixCommand } from '../../types';
import { prisma } from '../../database/client';
import { getBrandSettings } from '../../services/settings';
import { buildEmbed, errorEmbed, successEmbed, confirmationButtons } from '../../utils/builders';
import { EMOJI } from '../../config/defaults';

const command: SlashCommand = {
  data: new SlashCommandBuilder()
    .setName('purge')
    .setDescription('Bulk delete messages from this channel')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addSubcommand((sub) =>
      sub
        .setName('all')
        .setDescription('Delete a number of messages')
        .addIntegerOption((opt) =>
          opt.setName('amount').setDescription('Number of messages (1-100)').setRequired(true).setMinValue(1).setMaxValue(100)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('bots')
        .setDescription('Delete bot messages')
        .addIntegerOption((opt) =>
          opt.setName('amount').setDescription('Number of messages to scan (1-100)').setRequired(true).setMinValue(1).setMaxValue(100)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('user')
        .setDescription('Delete messages from a specific user')
        .addUserOption((opt) => opt.setName('target').setDescription('User').setRequired(true))
        .addIntegerOption((opt) =>
          opt.setName('amount').setDescription('Number of messages to scan (1-100)').setRequired(true).setMinValue(1).setMaxValue(100)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('links')
        .setDescription('Delete messages containing links')
        .addIntegerOption((opt) =>
          opt.setName('amount').setDescription('Number to scan').setRequired(true).setMinValue(1).setMaxValue(100)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('images')
        .setDescription('Delete messages with images/attachments')
        .addIntegerOption((opt) =>
          opt.setName('amount').setDescription('Number to scan').setRequired(true).setMinValue(1).setMaxValue(100)
        )
    ),

  module: 'moderation',
  staffOnly: true,
  cooldown: 5,

  async execute(interaction: ChatInputCommandInteraction) {
    await interaction.deferReply({ ephemeral: true });
    const brand = await getBrandSettings();
    const sub = interaction.options.getSubcommand();
    const amount = interaction.options.getInteger('amount', true);
    const channel = interaction.channel;

    if (!channel || channel.type !== ChannelType.GuildText) {
      await interaction.editReply({ embeds: [errorEmbed(brand, 'This command can only be used in text channels.')] });
      return;
    }

    try {
      const messages = await channel.messages.fetch({ limit: amount });
      let toDelete = messages;

      if (sub === 'bots') {
        toDelete = messages.filter((m) => m.author.bot);
      } else if (sub === 'user') {
        const target = interaction.options.getUser('target', true);
        toDelete = messages.filter((m) => m.author.id === target.id);
      } else if (sub === 'links') {
        const urlRegex = /https?:\/\//i;
        toDelete = messages.filter((m) => urlRegex.test(m.content));
      } else if (sub === 'images') {
        toDelete = messages.filter((m) => m.attachments.size > 0 || m.embeds.length > 0);
      }

      // Only delete messages < 14 days old (Discord limit)
      const twoWeeksAgo = Date.now() - 14 * 24 * 60 * 60 * 1000;
      const deletable = toDelete.filter((m) => m.createdTimestamp > twoWeeksAgo);

      const deleted = await channel.bulkDelete(deletable, true);

      await interaction.editReply({
        embeds: [
          successEmbed(brand, `Deleted **${deleted.size}** messages from <#${channel.id}>.`),
        ],
      });

      // Log to audit
      await prisma.auditLog.create({
        data: {
          guildId: interaction.guildId!,
          action: `PURGE_${sub.toUpperCase()}`,
          channelId: channel.id,
          details: { deleted: deleted.size, subcommand: sub },
        },
      });
    } catch (err: any) {
      await interaction.editReply({ embeds: [errorEmbed(brand, `Purge failed: ${err.message}`)] });
    }
  },
};

export default command;

export const prefixCommand: PrefixCommand = {
  name: 'purge',
  aliases: ['clear'],
  description: 'Bulk delete messages',
  staffOnly: true,
  async execute(message) {
    await message.reply('Use `/purge all <amount>` for the full purge command.');
  },
};
