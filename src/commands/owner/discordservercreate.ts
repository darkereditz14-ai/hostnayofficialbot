import {
  SlashCommandBuilder,
  ChatInputCommandInteraction,
  PermissionFlagsBits,
  ChannelType,
  OverwriteType,
} from 'discord.js';
import { SlashCommand } from '../../types';
import { getBrandSettings } from '../../services/settings';
import { buildEmbed, successEmbed, errorEmbed, confirmationButtons } from '../../utils/builders';
import { EMOJI } from '../../config/defaults';
import { prisma } from '../../database/client';
import { env } from '../../config';

// ─── Hyper Preset Layout ──────────────────────────────────────────────────────

const HYPER_PRESET = {
  categories: [
    {
      name: '📌 Start Here',
      channels: [
        { name: '✅・rules', type: 'text', locked: true },
        { name: '📌・info', type: 'text', locked: true },
        { name: '🎭・roles', type: 'text', locked: true },
        { name: '❓・faq', type: 'text', locked: true },
      ],
    },
    {
      name: '📢 Announcements',
      channels: [
        { name: '📢・announcements', type: 'announcement', locked: true },
        { name: '🛠️・updates', type: 'text', locked: true },
        { name: '🎉・giveaways', type: 'text' },
        { name: '📊・status', type: 'text', locked: true },
      ],
    },
    {
      name: '💬 Community',
      channels: [
        { name: '💬・general', type: 'text' },
        { name: '🌍・general-en', type: 'text' },
        { name: '📸・media', type: 'text' },
        { name: '💡・suggestions', type: 'text' },
        { name: '⭐・reviews', type: 'text' },
      ],
    },
    {
      name: '🛒 Hosting',
      channels: [
        { name: '🛒・store', type: 'text', locked: true },
        { name: '📦・plans', type: 'text', locked: true },
        { name: '🖥️・my-services', type: 'text' },
        { name: '💳・payments', type: 'text' },
        { name: '🔁・renewals', type: 'text' },
      ],
    },
    {
      name: '🎫 Support Center',
      channels: [
        { name: '🎫・open-ticket', type: 'text', locked: true },
        { name: '📘・support-info', type: 'text', locked: true },
      ],
    },
    {
      name: '🔒 Staff',
      private: true,
      channels: [
        { name: '🔒・staff-chat', type: 'text' },
        { name: '📝・staff-notes', type: 'text' },
        { name: '✅・approvals', type: 'text' },
        { name: '💼・staff-panel', type: 'text' },
      ],
    },
    {
      name: '📜 Logs',
      private: true,
      channels: [
        { name: '📜・mod-logs', type: 'text' },
        { name: '💸・payment-logs', type: 'text' },
        { name: '🖥️・service-logs', type: 'text' },
        { name: '🎫・ticket-logs', type: 'text' },
        { name: '🤖・bot-logs', type: 'text' },
      ],
    },
    {
      name: '🔊 Voice',
      channels: [
        { name: '🔊 General', type: 'voice' },
        { name: '🎮 Gaming', type: 'voice' },
        { name: '🎫 Support VC', type: 'voice' },
      ],
    },
  ],
};

const command: SlashCommand = {
  data: new SlashCommandBuilder()
    .setName('discordservercreate')
    .setDescription('Run the server setup wizard')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption((opt) =>
      opt
        .setName('preset')
        .setDescription('Server layout preset')
        .addChoices(
          { name: 'Hyper (Default)', value: 'hyper' },
          { name: 'Basic', value: 'basic' },
          { name: 'Full', value: 'full' },
          { name: 'Hosting', value: 'hosting' },
          { name: 'Community', value: 'community' },
        )
    )
    .addStringOption((opt) =>
      opt
        .setName('mode')
        .setDescription('Setup mode')
        .addChoices(
          { name: 'Preview (Dry run)', value: 'preview' },
          { name: 'Confirm (Create missing)', value: 'confirm' },
          { name: 'Fix Missing (Only create missing)', value: 'fix-missing' },
        )
    ),

  module: 'server-setup',
  ownerOnly: true,
  cooldown: 30,

  async execute(interaction: ChatInputCommandInteraction) {
    await interaction.deferReply({ ephemeral: true });
    const brand = await getBrandSettings();
    const preset = interaction.options.getString('preset') ?? 'hyper';
    const mode = interaction.options.getString('mode') ?? 'preview';

    if (mode === 'preview') {
      const layout = HYPER_PRESET;
      const summary = layout.categories
        .map(
          (cat) =>
            `**${cat.name}**\n${cat.channels.map((ch) => `  ${ch.type === 'voice' ? '🔊' : '📝'} ${ch.name}`).join('\n')}`,
        )
        .join('\n\n');

      const embed = buildEmbed(brand, {
        title: `${EMOJI.SERVER} Server Setup Preview — ${preset.toUpperCase()}`,
        description: `This will create the following structure:\n\n${summary.slice(0, 3800)}`,
        color: 0x1565c0,
        timestamp: true,
      });

      await interaction.editReply({ embeds: [embed] });
      return;
    }

    if (mode === 'confirm' || mode === 'fix-missing') {
      const guild = interaction.guild!;
      const results: string[] = [];
      let created = 0;
      let skipped = 0;

      for (const cat of HYPER_PRESET.categories) {
        // Check if category exists
        let category = guild.channels.cache.find(
          (ch) => ch.type === ChannelType.GuildCategory && ch.name === cat.name,
        );

        if (!category) {
          category = await guild.channels.create({
            name: cat.name,
            type: ChannelType.GuildCategory,
            permissionOverwrites: cat.private
              ? [{ id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] }]
              : [],
          });
          results.push(`✅ Category: ${cat.name}`);
          created++;
        } else {
          skipped++;
        }

        for (const ch of cat.channels) {
          const existing = guild.channels.cache.find(
            (c) => c.name === ch.name.replace(/[^a-z0-9\-]/gi, '').toLowerCase(),
          );

          if (existing && mode === 'fix-missing') {
            skipped++;
            continue;
          }

          const channelType =
            ch.type === 'voice'
              ? ChannelType.GuildVoice
              : ch.type === 'announcement'
              ? ChannelType.GuildAnnouncement
              : ChannelType.GuildText;

          await guild.channels.create({
            name: ch.name,
            type: channelType,
            parent: category.id,
            permissionOverwrites: ch.locked
              ? [{ id: guild.roles.everyone.id, deny: [PermissionFlagsBits.SendMessages] }]
              : [],
          });

          created++;
        }
      }

      // Log setup
      await prisma.serverSetupHistory.create({
        data: {
          guildId: guild.id,
          preset,
          performedBy: interaction.user.id,
          results: { created, skipped },
        },
      });

      await interaction.editReply({
        embeds: [
          successEmbed(
            brand,
            `Server setup complete!\n**Created:** ${created} channels/categories\n**Skipped:** ${skipped} existing`,
          ),
        ],
      });
    }
  },
};

export default command;
