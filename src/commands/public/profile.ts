import { SlashCommandBuilder, ChatInputCommandInteraction } from 'discord.js';
import { SlashCommand, PrefixCommand } from '../../types';
import { prisma } from '../../database/client';
import { getBrandSettings } from '../../services/settings';
import { buildEmbed, errorEmbed } from '../../utils/builders';
import { EMOJI } from '../../config/defaults';
import { findOrCreateUser } from '../../repositories/user.repository';

const command: SlashCommand = {
  data: new SlashCommandBuilder()
    .setName('profile')
    .setDescription('View your or another user\'s profile')
    .addUserOption((opt) =>
      opt.setName('user').setDescription('User to view profile of')
    ),

  module: 'community',
  cooldown: 5,

  async execute(interaction: ChatInputCommandInteraction) {
    await interaction.deferReply();
    const brand = await getBrandSettings();
    const targetUser = interaction.options.getUser('user') ?? interaction.user;
    const user = await findOrCreateUser(targetUser.id, targetUser.username, targetUser.displayAvatarURL());

    const [profile, levelRecord, dailyClaim, messageStats, voiceStats, inviteStats, loyaltyTier] = await Promise.all([
      prisma.profile.findUnique({ where: { userId: user.id } }),
      prisma.levelRecord.findUnique({ where: { userId: user.id } }),
      prisma.dailyClaim.findUnique({ where: { userId: user.id } }),
      prisma.messageStats.findUnique({ where: { userId: user.id } }),
      prisma.voiceStats.findUnique({ where: { userId: user.id } }),
      prisma.inviteStats.findUnique({ where: { userId: user.id } }),
      prisma.loyaltyTier.findUnique({ where: { userId: user.id } }),
    ]);

    const tierEmojis: Record<string, string> = {
      BRONZE: '🥉',
      SILVER: '🥈',
      GOLD: '🥇',
      PLATINUM: '💎',
      VIP: '👑',
    };

    const embed = buildEmbed(brand, {
      title: `${EMOJI.PANEL} ${targetUser.displayName}'s Profile`,
      thumbnail: targetUser.displayAvatarURL({ size: 256 }),
      fields: [
        {
          name: '⚡ Level',
          value: `Level **${levelRecord?.level ?? 0}** (${levelRecord?.xp ?? 0} XP)`,
          inline: true,
        },
        {
          name: EMOJI.WALLET + ' Wallet',
          value: `**${Number(profile?.walletBalance ?? 0).toFixed(2)}** credits`,
          inline: true,
        },
        {
          name: '🔥 Daily Streak',
          value: `**${dailyClaim?.streak ?? 0}** days`,
          inline: true,
        },
        {
          name: '💬 Messages',
          value: `**${messageStats?.validMessages ?? 0}**`,
          inline: true,
        },
        {
          name: '🔊 Voice',
          value: `**${Math.floor((voiceStats?.validSeconds ?? 0) / 3600)}h**`,
          inline: true,
        },
        {
          name: '📨 Invites',
          value: `**${inviteStats?.validInvites ?? 0}**`,
          inline: true,
        },
        {
          name: '🏆 Loyalty Tier',
          value: `${tierEmojis[loyaltyTier?.tier ?? 'BRONZE']} **${loyaltyTier?.tier ?? 'BRONZE'}**`,
          inline: true,
        },
        {
          name: '🛒 Total Spend',
          value: `**${Number(profile?.totalSpend ?? 0).toFixed(2)}**`,
          inline: true,
        },
      ],
      timestamp: true,
    });

    if (profile?.bio) {
      embed.setDescription(`*${profile.bio}*`);
    }

    await interaction.editReply({ embeds: [embed] });
  },
};

export default command;

export const prefixCommand: PrefixCommand = {
  name: 'profile',
  aliases: ['pf'],
  description: 'View your profile',
  async execute(message) {
    await message.reply('Use `/profile` to view your profile.');
  },
};
