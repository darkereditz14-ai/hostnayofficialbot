import { SlashCommandBuilder, ChatInputCommandInteraction } from 'discord.js';
import { SlashCommand, PrefixCommand } from '../../types';
import { prisma } from '../../database/client';
import { getBrandSettings } from '../../services/settings';
import { buildEmbed, errorEmbed, successEmbed } from '../../utils/builders';
import { EMOJI } from '../../config/defaults';
import { findOrCreateUser } from '../../repositories/user.repository';

const command: SlashCommand = {
  data: new SlashCommandBuilder()
    .setName('wallet')
    .setDescription('Manage your wallet and store credit')
    .addSubcommand((sub) => sub.setName('balance').setDescription('Check your wallet balance'))
    .addSubcommand((sub) =>
      sub
        .setName('history')
        .setDescription('View your wallet transaction history')
        .addIntegerOption((opt) =>
          opt.setName('page').setDescription('Page number').setMinValue(1)
        )
    ),

  module: 'payments',
  cooldown: 5,

  async execute(interaction: ChatInputCommandInteraction) {
    await interaction.deferReply({ ephemeral: true });
    const brand = await getBrandSettings();
    const user = await findOrCreateUser(interaction.user.id, interaction.user.username);
    const sub = interaction.options.getSubcommand();

    if (sub === 'balance') {
      const profile = await prisma.profile.findUnique({ where: { userId: user.id } });
      const embed = buildEmbed(brand, {
        title: `${EMOJI.WALLET} Your Wallet`,
        fields: [
          {
            name: 'Balance',
            value: `**${Number(profile?.walletBalance ?? 0).toFixed(2)}** credits`,
            inline: true,
          },
          {
            name: 'Total Spend',
            value: `**${Number(profile?.totalSpend ?? 0).toFixed(2)}**`,
            inline: true,
          },
        ],
        timestamp: true,
      });
      await interaction.editReply({ embeds: [embed] });
    }

    if (sub === 'history') {
      const page = interaction.options.getInteger('page') ?? 1;
      const perPage = 10;

      const [txs, total] = await Promise.all([
        prisma.walletTransaction.findMany({
          where: { userId: user.id },
          orderBy: { createdAt: 'desc' },
          skip: (page - 1) * perPage,
          take: perPage,
        }),
        prisma.walletTransaction.count({ where: { userId: user.id } }),
      ]);

      if (!txs.length) {
        await interaction.editReply({
          embeds: [buildEmbed(brand, { description: 'No wallet transactions yet.' })],
        });
        return;
      }

      const embed = buildEmbed(brand, {
        title: `${EMOJI.WALLET} Wallet History`,
        description: txs
          .map((tx) => {
            const sign = Number(tx.amount) >= 0 ? '+' : '';
            return `${sign}${Number(tx.amount).toFixed(2)} — ${tx.description} — <t:${Math.floor(tx.createdAt.getTime() / 1000)}:R>`;
          })
          .join('\n'),
        footer: `Page ${page} of ${Math.ceil(total / perPage)}`,
        timestamp: true,
      });

      await interaction.editReply({ embeds: [embed] });
    }
  },
};

export default command;

export const prefixCommand: PrefixCommand = {
  name: 'wallet',
  aliases: ['bal'],
  description: 'Manage your wallet',
  async execute(message) {
    await message.reply('Use `/wallet balance` to check your balance.');
  },
};
