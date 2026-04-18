import { SlashCommandBuilder, ChatInputCommandInteraction, PermissionFlagsBits } from 'discord.js';
import { SlashCommand, PrefixCommand } from '../../types';
import { prisma } from '../../database/client';
import { getBrandSettings } from '../../services/settings';
import { buildEmbed, successEmbed, errorEmbed } from '../../utils/builders';
import { EMOJI } from '../../config/defaults';
import { findOrCreateUser } from '../../repositories/user.repository';
import { isHigherInHierarchy } from '../../permissions';
import { prisma as db } from '../../database/client';

const command: SlashCommand = {
  data: new SlashCommandBuilder()
    .setName('warn')
    .setDescription('Issue a warning to a user')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption((opt) =>
      opt.setName('user').setDescription('User to warn').setRequired(true)
    )
    .addStringOption((opt) =>
      opt.setName('reason').setDescription('Reason for the warning').setRequired(true)
    ),

  module: 'moderation',
  staffOnly: true,
  cooldown: 3,

  async execute(interaction: ChatInputCommandInteraction) {
    await interaction.deferReply({ ephemeral: false });

    const brand = await getBrandSettings();
    const targetUser = interaction.options.getUser('user', true);
    const reason = interaction.options.getString('reason', true);

    if (targetUser.bot) {
      await interaction.editReply({ embeds: [errorEmbed(brand, 'You cannot warn a bot.')] });
      return;
    }

    if (targetUser.id === interaction.user.id) {
      await interaction.editReply({ embeds: [errorEmbed(brand, 'You cannot warn yourself.')] });
      return;
    }

    const targetMember = interaction.guild?.members.cache.get(targetUser.id);
    const issuerMember = interaction.guild?.members.cache.get(interaction.user.id)!;

    if (targetMember && !isHigherInHierarchy(issuerMember, targetMember)) {
      await interaction.editReply({ embeds: [errorEmbed(brand, 'You cannot warn someone with a higher or equal role.')] });
      return;
    }

    // Ensure DB users exist
    const target = await findOrCreateUser(targetUser.id, targetUser.username);
    const issuer = await findOrCreateUser(interaction.user.id, interaction.user.username);

    // Create warning
    const action = await prisma.moderationAction.create({
      data: {
        guildId: interaction.guildId!,
        targetId: target.id,
        issuerId: issuer.id,
        type: 'WARN',
        reason,
      },
    });

    // Count total warnings
    const totalWarnings = await prisma.moderationAction.count({
      where: { guildId: interaction.guildId!, targetId: target.id, type: 'WARN', active: true },
    });

    const embed = buildEmbed(brand, {
      title: `${EMOJI.WARNING} Warning Issued`,
      fields: [
        { name: 'User', value: `${targetUser.tag} (<@${targetUser.id}>)`, inline: true },
        { name: 'Moderator', value: `<@${interaction.user.id}>`, inline: true },
        { name: 'Reason', value: reason, inline: false },
        { name: 'Total Warnings', value: `${totalWarnings}`, inline: true },
        { name: 'Case ID', value: `\`${action.id.slice(0, 8)}\``, inline: true },
      ],
      color: 0xe65100,
      timestamp: true,
    });

    await interaction.editReply({ embeds: [embed] });

    // Try to DM the user
    try {
      await targetUser.send({
        embeds: [buildEmbed(brand, {
          title: `${EMOJI.WARNING} You received a warning`,
          description: `You have been warned in **${interaction.guild?.name}**.`,
          fields: [
            { name: 'Reason', value: reason, inline: false },
            { name: 'Total Warnings', value: `${totalWarnings}`, inline: true },
          ],
          color: 0xe65100,
        })],
      });
    } catch {}
  },
};

export default command;

export const prefixCommand: PrefixCommand = {
  name: 'warn',
  aliases: ['warn'],
  description: 'Issue a warning to a user',
  staffOnly: true,
  async execute(message, args) {
    const brand = await getBrandSettings();
    if (!args[0]) {
      await message.reply({ embeds: [errorEmbed(brand, 'Usage: `,warn @user <reason>`')] });
      return;
    }
    await message.reply({ embeds: [buildEmbed(brand, { description: 'Use `/warn` for the full command with slash support.' })] });
  },
};
