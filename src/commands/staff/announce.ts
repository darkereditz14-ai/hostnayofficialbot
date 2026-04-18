import { SlashCommandBuilder, ChatInputCommandInteraction, PermissionFlagsBits } from 'discord.js';
import { SlashCommand, PrefixCommand } from '../../types';
import { prisma } from '../../database/client';
import { getBrandSettings } from '../../services/settings';
import { buildEmbed, errorEmbed, successEmbed } from '../../utils/builders';
import { EMOJI } from '../../config/defaults';
import { env } from '../../config';

const command: SlashCommand = {
  data: new SlashCommandBuilder()
    .setName('announce')
    .setDescription('Post a branded announcement')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addStringOption((opt) =>
      opt.setName('message').setDescription('Announcement message').setRequired(true)
    )
    .addChannelOption((opt) =>
      opt.setName('channel').setDescription('Target channel (defaults to current)')
    )
    .addStringOption((opt) =>
      opt.setName('title').setDescription('Optional title')
    )
    .addBooleanOption((opt) =>
      opt.setName('mention_everyone').setDescription('Mention @everyone')
    ),

  module: 'announcements',
  staffOnly: true,
  cooldown: 10,

  async execute(interaction: ChatInputCommandInteraction) {
    await interaction.deferReply({ ephemeral: true });
    const brand = await getBrandSettings();
    const message = interaction.options.getString('message', true);
    const title = interaction.options.getString('title');
    const mentionEveryone = interaction.options.getBoolean('mention_everyone') ?? false;
    const targetChannel = (interaction.options.getChannel('channel') ?? interaction.channel) as any;

    const embed = buildEmbed(brand, {
      title: title ?? `📢 ${brand.hostName} Announcement`,
      description: message,
      color: parseInt(brand.announcementColor.replace('#', ''), 16),
      author: { name: brand.authorName, iconURL: brand.authorIconUrl ?? undefined },
      thumbnail: brand.thumbnailUrl,
      timestamp: true,
    });

    const content = mentionEveryone ? '@everyone' : undefined;
    await targetChannel.send({ content, embeds: [embed] });

    // Log broadcast
    await prisma.broadcastHistory.create({
      data: {
        guildId: env.GUILD_ID,
        type: 'ANNOUNCE',
        sentBy: interaction.user.id,
        messageData: { title, message, channelId: targetChannel.id },
        sentCount: 1,
      },
    });

    await interaction.editReply({ embeds: [successEmbed(brand, `Announcement posted in <#${targetChannel.id}>.`)] });
  },
};

export default command;

export const prefixCommand: PrefixCommand = {
  name: 'announce',
  aliases: ['ann'],
  description: 'Post an announcement',
  staffOnly: true,
  async execute(message, args) {
    if (!args.length) {
      await message.reply('Usage: `,announce <message>`');
      return;
    }
    await message.reply('Use `/announce` for the full announcement command with embed support.');
  },
};
