import {
  SlashCommandBuilder,
  ChatInputCommandInteraction,
  PermissionFlagsBits,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
} from 'discord.js';
import { SlashCommand, PrefixCommand } from '../../types';
import { prisma } from '../../database/client';
import { getBrandSettings } from '../../services/settings';
import { buildEmbed, errorEmbed, successEmbed } from '../../utils/builders';
import { EMOJI } from '../../config/defaults';
import { env } from '../../config';

const command: SlashCommand = {
  data: new SlashCommandBuilder()
    .setName('giveaway')
    .setDescription('Manage giveaways')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageEvents)
    .addSubcommand((sub) =>
      sub
        .setName('start')
        .setDescription('Start a new giveaway')
        .addStringOption((opt) => opt.setName('prize').setDescription('What are you giving away?').setRequired(true))
        .addStringOption((opt) =>
          opt
            .setName('duration')
            .setDescription('Duration (e.g. 1h, 30m, 7d)')
            .setRequired(true)
        )
        .addIntegerOption((opt) =>
          opt.setName('winners').setDescription('Number of winners').setMinValue(1).setMaxValue(20)
        )
        .addChannelOption((opt) =>
          opt.setName('channel').setDescription('Channel to host giveaway in')
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('end')
        .setDescription('End a giveaway early')
        .addStringOption((opt) => opt.setName('id').setDescription('Giveaway ID').setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName('reroll')
        .setDescription('Reroll a giveaway winner')
        .addStringOption((opt) => opt.setName('id').setDescription('Giveaway ID').setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName('list')
        .setDescription('List active giveaways')
    ),

  module: 'giveaways',
  staffOnly: true,

  async execute(interaction: ChatInputCommandInteraction) {
    await interaction.deferReply({ ephemeral: true });
    const brand = await getBrandSettings();
    const sub = interaction.options.getSubcommand();

    if (sub === 'start') {
      const prize = interaction.options.getString('prize', true);
      const durationStr = interaction.options.getString('duration', true);
      const winnerCount = interaction.options.getInteger('winners') ?? 1;
      const channel = (interaction.options.getChannel('channel') ?? interaction.channel) as any;

      const durationMs = parseDuration(durationStr);
      if (!durationMs) {
        await interaction.editReply({ embeds: [errorEmbed(brand, 'Invalid duration. Use format: `1h`, `30m`, `7d`')] });
        return;
      }

      const endsAt = new Date(Date.now() + durationMs);

      const giveaway = await prisma.giveaway.create({
        data: {
          guildId: interaction.guildId!,
          channelId: channel.id,
          title: `🎉 Giveaway — ${prize}`,
          prize,
          winnerCount,
          endsAt,
          createdBy: interaction.user.id,
        },
      });

      const embed = buildEmbed(brand, {
        title: `${EMOJI.GIVEAWAY} Giveaway!`,
        description: [
          `**Prize:** ${prize}`,
          `**Winners:** ${winnerCount}`,
          `**Ends:** <t:${Math.floor(endsAt.getTime() / 1000)}:R>`,
          '',
          'React with 🎉 to enter!',
        ].join('\n'),
        color: 0xf9a825,
        timestamp: true,
      });

      const msg = await channel.send({ embeds: [embed] });
      await msg.react('🎉');

      await prisma.giveaway.update({
        where: { id: giveaway.id },
        data: { messageId: msg.id },
      });

      await interaction.editReply({
        embeds: [successEmbed(brand, `Giveaway started in <#${channel.id}>! Ends <t:${Math.floor(endsAt.getTime() / 1000)}:R>`)],
      });
    }

    if (sub === 'list') {
      const giveaways = await prisma.giveaway.findMany({
        where: { guildId: interaction.guildId!, status: 'ACTIVE' },
        orderBy: { endsAt: 'asc' },
      });

      if (!giveaways.length) {
        await interaction.editReply({ embeds: [buildEmbed(brand, { description: 'No active giveaways.' })] });
        return;
      }

      const embed = buildEmbed(brand, {
        title: `${EMOJI.GIVEAWAY} Active Giveaways`,
        fields: giveaways.map((g) => ({
          name: g.prize,
          value: `Ends: <t:${Math.floor(g.endsAt.getTime() / 1000)}:R> | Winners: ${g.winnerCount}`,
          inline: false,
        })),
        timestamp: true,
      });
      await interaction.editReply({ embeds: [embed] });
    }

    if (sub === 'end' || sub === 'reroll') {
      const id = interaction.options.getString('id', true);
      const giveaway = await prisma.giveaway.findUnique({ where: { id } });
      if (!giveaway) {
        await interaction.editReply({ embeds: [errorEmbed(brand, 'Giveaway not found.')] });
        return;
      }

      const entries = await prisma.giveawayEntry.findMany({ where: { giveawayId: id } });
      if (!entries.length) {
        await interaction.editReply({ embeds: [errorEmbed(brand, 'No entries for this giveaway.')] });
        return;
      }

      // Pick winners randomly
      const shuffled = entries.sort(() => Math.random() - 0.5);
      const winners = shuffled.slice(0, giveaway.winnerCount);

      for (const w of winners) {
        await prisma.giveawayWinner.create({
          data: { giveawayId: id, userId: w.userId },
        });
      }

      const winnerUsers = await Promise.all(
        winners.map((w) =>
          prisma.user.findUnique({ where: { id: w.userId }, select: { discordId: true } }),
        ),
      );

      const winnerMentions = winnerUsers
        .filter(Boolean)
        .map((u) => `<@${u!.discordId}>`)
        .join(', ');

      if (sub === 'end') {
        await prisma.giveaway.update({
          where: { id },
          data: { status: 'ENDED', endedAt: new Date() },
        });
      }

      const channel = interaction.guild?.channels.cache.get(giveaway.channelId) as any;
      if (channel) {
        await channel.send({
          content: `🎉 Giveaway **${giveaway.prize}** has ended!\n**Winners:** ${winnerMentions}`,
        }).catch(() => {});
      }

      await interaction.editReply({
        embeds: [successEmbed(brand, `Winners selected: ${winnerMentions}`)],
      });
    }
  },
};

function parseDuration(str: string): number | null {
  const match = str.match(/^(\d+)(m|h|d)$/i);
  if (!match) return null;
  const num = parseInt(match[1]);
  const unit = match[2].toLowerCase();
  const multipliers: Record<string, number> = { m: 60000, h: 3600000, d: 86400000 };
  return num * multipliers[unit];
}

export default command;

export const prefixCommand: PrefixCommand = {
  name: 'giveaway',
  aliases: ['gw'],
  description: 'Manage giveaways',
  staffOnly: true,
  async execute(message) {
    await message.reply('Use `/giveaway start` to create a giveaway.');
  },
};
