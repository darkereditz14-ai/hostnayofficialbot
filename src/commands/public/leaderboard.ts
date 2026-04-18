import { SlashCommandBuilder, ChatInputCommandInteraction } from 'discord.js';
import { SlashCommand, PrefixCommand } from '../../types';
import { prisma } from '../../database/client';
import { getBrandSettings } from '../../services/settings';
import { buildEmbed } from '../../utils/builders';
import { EMOJI } from '../../config/defaults';
import { findOrCreateUser } from '../../repositories/user.repository';

const command: SlashCommand = {
  data: new SlashCommandBuilder()
    .setName('leaderboard')
    .setDescription('View server leaderboards')
    .addStringOption((opt) =>
      opt
        .setName('type')
        .setDescription('Leaderboard type')
        .addChoices(
          { name: '📨 Invites', value: 'invites' },
          { name: '💬 Messages', value: 'messages' },
          { name: '🔊 Voice', value: 'voice' },
          { name: '⭐ Level', value: 'level' },
          { name: '🤝 Affiliates', value: 'affiliates' },
        )
    )
    .addStringOption((opt) =>
      opt
        .setName('period')
        .setDescription('Time period')
        .addChoices(
          { name: 'All Time', value: 'all' },
          { name: 'This Month', value: 'monthly' },
        )
    ),

  module: 'community',
  cooldown: 10,

  async execute(interaction: ChatInputCommandInteraction) {
    await interaction.deferReply();
    const brand = await getBrandSettings();
    const type = interaction.options.getString('type') ?? 'messages';

    let entries: { discordId: string; value: number; label: string }[] = [];

    if (type === 'messages') {
      const stats = await prisma.messageStats.findMany({
        where: { guildId: interaction.guildId! },
        orderBy: { validMessages: 'desc' },
        take: 10,
        include: { user: { select: { discordId: true } } },
      });
      entries = stats.map((s) => ({
        discordId: s.user.discordId,
        value: s.validMessages,
        label: 'messages',
      }));
    } else if (type === 'invites') {
      const stats = await prisma.inviteStats.findMany({
        where: { guildId: interaction.guildId! },
        orderBy: { validInvites: 'desc' },
        take: 10,
        include: { user: { select: { discordId: true } } },
      });
      entries = stats.map((s) => ({
        discordId: s.user.discordId,
        value: s.validInvites,
        label: 'invites',
      }));
    } else if (type === 'voice') {
      const stats = await prisma.voiceStats.findMany({
        where: { guildId: interaction.guildId! },
        orderBy: { validSeconds: 'desc' },
        take: 10,
        include: { user: { select: { discordId: true } } },
      });
      entries = stats.map((s) => ({
        discordId: s.user.discordId,
        value: Math.floor(s.validSeconds / 3600),
        label: 'hours',
      }));
    } else if (type === 'level') {
      const stats = await prisma.levelRecord.findMany({
        where: { guildId: interaction.guildId! },
        orderBy: { xp: 'desc' },
        take: 10,
        include: { user: { select: { discordId: true } } },
      });
      entries = stats.map((s) => ({
        discordId: s.user.discordId,
        value: s.xp,
        label: 'XP',
      }));
    } else if (type === 'affiliates') {
      const stats = await prisma.affiliate.findMany({
        where: { guildId: interaction.guildId! },
        orderBy: { totalEarnings: 'desc' },
        take: 10,
        include: { user: { select: { discordId: true } } },
      });
      entries = stats.map((s) => ({
        discordId: s.user.discordId,
        value: Number(s.totalEarnings),
        label: 'earned',
      }));
    }

    const medals = ['🥇', '🥈', '🥉'];
    const description = entries.length
      ? entries
          .map(
            (e, i) =>
              `${medals[i] ?? `**${i + 1}.**`} <@${e.discordId}> — **${e.value}** ${e.label}`,
          )
          .join('\n')
      : 'No data yet.';

    const titles: Record<string, string> = {
      messages: `${EMOJI.LEVEL} Message Leaderboard`,
      invites: '📨 Invite Leaderboard',
      voice: '🔊 Voice Leaderboard',
      level: '⚡ Level Leaderboard',
      affiliates: `${EMOJI.PARTNER} Affiliate Leaderboard`,
    };

    const embed = buildEmbed(brand, {
      title: titles[type],
      description,
      timestamp: true,
    });

    await interaction.editReply({ embeds: [embed] });
  },
};

export default command;

export const prefixCommand: PrefixCommand = {
  name: 'leaderboard',
  aliases: ['lb'],
  description: 'View server leaderboards',
  async execute(message) {
    await message.reply('Use `/leaderboard` to view the leaderboards.');
  },
};
