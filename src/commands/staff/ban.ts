import { SlashCommandBuilder, ChatInputCommandInteraction, PermissionFlagsBits } from 'discord.js';
import { SlashCommand, PrefixCommand } from '../../types';
import { prisma } from '../../database/client';
import { getBrandSettings } from '../../services/settings';
import { buildEmbed, errorEmbed } from '../../utils/builders';
import { EMOJI } from '../../config/defaults';
import { findOrCreateUser } from '../../repositories/user.repository';
import { isHigherInHierarchy } from '../../permissions';

const command: SlashCommand = {
  data: new SlashCommandBuilder()
    .setName('ban')
    .setDescription('Ban a user from the server')
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addUserOption((opt) => opt.setName('user').setDescription('User to ban').setRequired(true))
    .addStringOption((opt) => opt.setName('reason').setDescription('Reason for ban').setRequired(true))
    .addIntegerOption((opt) =>
      opt.setName('delete_days').setDescription('Days of messages to delete (0-7)').setMinValue(0).setMaxValue(7)
    ),

  module: 'moderation',
  staffOnly: true,

  async execute(interaction: ChatInputCommandInteraction) {
    await interaction.deferReply();
    const brand = await getBrandSettings();
    const targetUser = interaction.options.getUser('user', true);
    const reason = interaction.options.getString('reason', true);
    const deleteDays = interaction.options.getInteger('delete_days') ?? 1;

    if (targetUser.id === interaction.user.id) {
      await interaction.editReply({ embeds: [errorEmbed(brand, 'You cannot ban yourself.')] });
      return;
    }

    const targetMember = interaction.guild?.members.cache.get(targetUser.id);
    const issuerMember = interaction.guild?.members.cache.get(interaction.user.id)!;

    if (targetMember && !isHigherInHierarchy(issuerMember, targetMember)) {
      await interaction.editReply({ embeds: [errorEmbed(brand, 'Cannot ban user with equal or higher role.')] });
      return;
    }

    const target = await findOrCreateUser(targetUser.id, targetUser.username);
    const issuer = await findOrCreateUser(interaction.user.id, interaction.user.username);

    try {
      await targetUser
        .send({
          embeds: [
            buildEmbed(brand, {
              title: `${EMOJI.FAILED} You have been banned`,
              description: `You were banned from **${interaction.guild?.name}**.\nReason: ${reason}`,
              color: 0xb71c1c,
            }),
          ],
        })
        .catch(() => {});

      await interaction.guild?.members.ban(targetUser.id, {
        deleteMessageSeconds: deleteDays * 86400,
        reason,
      });

      await prisma.moderationAction.create({
        data: {
          guildId: interaction.guildId!,
          targetId: target.id,
          issuerId: issuer.id,
          type: 'BAN',
          reason,
        },
      });

      await interaction.editReply({
        embeds: [
          buildEmbed(brand, {
            title: `${EMOJI.FAILED} User Banned`,
            fields: [
              { name: 'User', value: `${targetUser.tag} (${targetUser.id})`, inline: true },
              { name: 'Moderator', value: `<@${interaction.user.id}>`, inline: true },
              { name: 'Reason', value: reason, inline: false },
            ],
            color: 0xb71c1c,
            timestamp: true,
          }),
        ],
      });
    } catch (err: any) {
      await interaction.editReply({ embeds: [errorEmbed(brand, `Failed to ban: ${err.message}`)] });
    }
  },
};

export default command;

export const prefixCommand: PrefixCommand = {
  name: 'ban',
  aliases: ['ban'],
  description: 'Ban a user',
  staffOnly: true,
  async execute(message) {
    await message.reply('Use `/ban` for the full ban command.');
  },
};
