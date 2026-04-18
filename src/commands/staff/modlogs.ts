import { SlashCommandBuilder, ChatInputCommandInteraction, PermissionFlagsBits } from 'discord.js';
import { SlashCommand, PrefixCommand } from '../../types';
import { prisma } from '../../database/client';
import { getBrandSettings } from '../../services/settings';
import { buildEmbed, errorEmbed, successEmbed } from '../../utils/builders';
import { EMOJI } from '../../config/defaults';
import { findOrCreateUser } from '../../repositories/user.repository';

const command: SlashCommand = {
  data: new SlashCommandBuilder()
    .setName('modlogs')
    .setDescription('View moderation history for a user')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption((opt) => opt.setName('user').setDescription('Target user').setRequired(true))
    .addStringOption((opt) =>
      opt
        .setName('type')
        .setDescription('Filter by action type')
        .addChoices(
          { name: 'All', value: 'ALL' },
          { name: 'Warnings', value: 'WARN' },
          { name: 'Bans', value: 'BAN' },
          { name: 'Mutes', value: 'MUTE' },
          { name: 'Kicks', value: 'KICK' },
        )
    ),

  module: 'moderation',
  staffOnly: true,
  cooldown: 3,

  async execute(interaction: ChatInputCommandInteraction) {
    await interaction.deferReply({ ephemeral: true });
    const brand = await getBrandSettings();
    const targetUser = interaction.options.getUser('user', true);
    const typeFilter = interaction.options.getString('type') ?? 'ALL';

    const target = await findOrCreateUser(targetUser.id, targetUser.username);

    const where: any = {
      guildId: interaction.guildId!,
      targetId: target.id,
    };
    if (typeFilter !== 'ALL') where.type = typeFilter;

    const actions = await prisma.moderationAction.findMany({
      where,
      include: { issuer: { select: { discordId: true } } },
      orderBy: { createdAt: 'desc' },
      take: 15,
    });

    if (!actions.length) {
      await interaction.editReply({
        embeds: [buildEmbed(brand, { description: `No moderation records found for ${targetUser.tag}.` })],
      });
      return;
    }

    const embed = buildEmbed(brand, {
      title: `${EMOJI.STAFF} Modlogs — ${targetUser.tag}`,
      description: actions
        .map(
          (a) =>
            `\`${a.type}\` by <@${a.issuer.discordId}> — ${a.reason ?? 'No reason'} — <t:${Math.floor(a.createdAt.getTime() / 1000)}:R>`,
        )
        .join('\n'),
      thumbnail: targetUser.displayAvatarURL(),
      timestamp: true,
    });

    await interaction.editReply({ embeds: [embed] });
  },
};

export default command;

export const prefixCommand: PrefixCommand = {
  name: 'modlogs',
  aliases: ['modlogs'],
  description: 'View moderation history',
  staffOnly: true,
  async execute(message, args) {
    await message.reply('Use `/modlogs <user>` to view moderation history.');
  },
};
