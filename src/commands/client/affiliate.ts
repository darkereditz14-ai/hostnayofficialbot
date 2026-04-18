import { SlashCommandBuilder, ChatInputCommandInteraction } from 'discord.js';
import { SlashCommand, PrefixCommand } from '../../types';
import { prisma } from '../../database/client';
import { getBrandSettings } from '../../services/settings';
import { buildEmbed, successEmbed, errorEmbed } from '../../utils/builders';
import { EMOJI } from '../../config/defaults';
import { findOrCreateUser } from '../../repositories/user.repository';
import { env } from '../../config';

const command: SlashCommand = {
  data: new SlashCommandBuilder()
    .setName('affiliate')
    .setDescription('Manage your affiliate account')
    .addSubcommand((sub) => sub.setName('dashboard').setDescription('View affiliate dashboard'))
    .addSubcommand((sub) => sub.setName('code').setDescription('Get your referral code'))
    .addSubcommand((sub) => sub.setName('history').setDescription('View referral history'))
    .addSubcommand((sub) => sub.setName('payout').setDescription('Request a payout')),

  module: 'affiliate',
  cooldown: 5,

  async execute(interaction: ChatInputCommandInteraction) {
    await interaction.deferReply({ ephemeral: true });
    const brand = await getBrandSettings();
    const user = await findOrCreateUser(interaction.user.id, interaction.user.username);
    const sub = interaction.options.getSubcommand();

    let affiliate = await prisma.affiliate.findUnique({ where: { userId: user.id } });

    if (!affiliate && (sub === 'code' || sub === 'dashboard')) {
      // Auto-create affiliate account
      const code = `${interaction.user.username.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8)}${Math.floor(Math.random() * 1000)}`;
      affiliate = await prisma.affiliate.create({
        data: {
          userId: user.id,
          guildId: env.GUILD_ID,
          code,
        },
      });
    }

    if (sub === 'dashboard') {
      if (!affiliate) {
        await interaction.editReply({ embeds: [errorEmbed(brand, 'No affiliate account found.')] });
        return;
      }

      const embed = buildEmbed(brand, {
        title: `${EMOJI.PARTNER} Affiliate Dashboard`,
        fields: [
          { name: 'Your Code', value: `\`${affiliate.code}\``, inline: true },
          { name: 'Total Referrals', value: `${affiliate.totalReferrals}`, inline: true },
          { name: 'Valid Referrals', value: `${affiliate.validReferrals}`, inline: true },
          { name: 'Total Earnings', value: `${Number(affiliate.totalEarnings).toFixed(2)}`, inline: true },
          { name: 'Pending Earnings', value: `${Number(affiliate.pendingEarnings).toFixed(2)}`, inline: true },
          { name: 'Paid Out', value: `${Number(affiliate.paidEarnings).toFixed(2)}`, inline: true },
        ],
        timestamp: true,
      });
      await interaction.editReply({ embeds: [embed] });
    }

    if (sub === 'code') {
      await interaction.editReply({
        embeds: [
          buildEmbed(brand, {
            title: `${EMOJI.PARTNER} Your Referral Code`,
            description: `Share this code with friends:\n\n**Code:** \`${affiliate?.code}\`\n\nWhen someone uses your code on their first purchase, you earn a commission!`,
          }),
        ],
      });
    }

    if (sub === 'history') {
      if (!affiliate) {
        await interaction.editReply({ embeds: [errorEmbed(brand, 'No affiliate account.')] });
        return;
      }

      const history = await prisma.affiliateHistory.findMany({
        where: { affiliateId: affiliate.id },
        orderBy: { createdAt: 'desc' },
        take: 10,
      });

      const embed = buildEmbed(brand, {
        title: `${EMOJI.PARTNER} Referral History`,
        description: history.length
          ? history
              .map((h) => `• Referral — **${Number(h.commission).toFixed(2)}** — ${h.status} — <t:${Math.floor(h.createdAt.getTime() / 1000)}:R>`)
              .join('\n')
          : 'No referrals yet.',
        timestamp: true,
      });
      await interaction.editReply({ embeds: [embed] });
    }

    if (sub === 'payout') {
      if (!affiliate || Number(affiliate.pendingEarnings) <= 0) {
        await interaction.editReply({ embeds: [errorEmbed(brand, 'No pending earnings available for payout.')] });
        return;
      }

      await interaction.editReply({
        embeds: [
          buildEmbed(brand, {
            description: 'To request a payout, please open a ticket using `/ticket open` and select "Affiliate Help".',
          }),
        ],
      });
    }
  },
};

export default command;

export const prefixCommand: PrefixCommand = {
  name: 'affiliate',
  aliases: ['aff'],
  description: 'Manage your affiliate account',
  async execute(message) {
    await message.reply('Use `/affiliate dashboard` to view your affiliate stats.');
  },
};
