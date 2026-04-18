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
    .setName('daily')
    .setDescription('Claim your daily reward'),

  module: 'fun',
  cooldown: 5,

  async execute(interaction: ChatInputCommandInteraction) {
    await interaction.deferReply({ ephemeral: true });
    const brand = await getBrandSettings();
    const user = await findOrCreateUser(interaction.user.id, interaction.user.username);

    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    let daily = await prisma.dailyClaim.findUnique({ where: { userId: user.id } });

    if (daily?.lastClaimAt) {
      const lastClaim = new Date(daily.lastClaimAt);
      const lastClaimDay = new Date(lastClaim.getFullYear(), lastClaim.getMonth(), lastClaim.getDate());

      if (lastClaimDay.getTime() >= today.getTime()) {
        const tomorrow = new Date(today);
        tomorrow.setDate(tomorrow.getDate() + 1);
        const resetTs = Math.floor(tomorrow.getTime() / 1000);

        await interaction.editReply({
          embeds: [
            errorEmbed(
              brand,
              `You already claimed your daily reward! Come back <t:${resetTs}:R>.`,
            ),
          ],
        });
        return;
      }
    }

    // Calculate streak
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const prevStreak = daily?.streak ?? 0;
    let newStreak = 1;

    if (daily?.lastClaimAt) {
      const lastClaim = new Date(daily.lastClaimAt);
      const lastClaimDay = new Date(lastClaim.getFullYear(), lastClaim.getMonth(), lastClaim.getDate());
      if (lastClaimDay.getTime() === yesterday.getTime()) {
        newStreak = prevStreak + 1;
      }
    }

    // Reward calculation
    const baseCoins = 100;
    const streakBonus = Math.min(newStreak * 10, 500);
    const totalCoins = baseCoins + streakBonus;

    // Update claim
    await prisma.dailyClaim.upsert({
      where: { userId: user.id },
      create: {
        userId: user.id,
        guildId: env.GUILD_ID,
        streak: newStreak,
        lastClaimAt: now,
        totalClaims: 1,
      },
      update: {
        streak: newStreak,
        lastClaimAt: now,
        totalClaims: { increment: 1 },
      },
    });

    // Grant wallet credits
    const { addWalletCredit } = await import('../../repositories/user.repository');
    await addWalletCredit(user.id, totalCoins, 'Daily reward', 'REWARD').catch(() => {});

    const embed = buildEmbed(brand, {
      title: `${EMOJI.DAILY} Daily Reward Claimed!`,
      fields: [
        { name: 'Base Reward', value: `${baseCoins} coins`, inline: true },
        { name: 'Streak Bonus', value: `+${streakBonus} coins`, inline: true },
        { name: 'Total', value: `**${totalCoins} coins**`, inline: true },
        { name: 'Current Streak', value: `🔥 ${newStreak} day${newStreak !== 1 ? 's' : ''}`, inline: true },
      ],
      color: 0xf9a825,
      timestamp: true,
    });

    await interaction.editReply({ embeds: [embed] });
  },
};

export default command;

export const prefixCommand: PrefixCommand = {
  name: 'daily',
  aliases: ['daily'],
  description: 'Claim your daily reward',
  async execute(message) {
    await message.reply('Use `/daily` to claim your daily reward.');
  },
};
