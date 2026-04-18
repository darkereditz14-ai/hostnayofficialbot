import { SlashCommandBuilder, ChatInputCommandInteraction, PermissionFlagsBits } from 'discord.js';
import { SlashCommand, PrefixCommand } from '../../types';
import { prisma } from '../../database/client';
import { getBrandSettings, invalidateSettingsCache } from '../../services/settings';
import { buildEmbed, errorEmbed, successEmbed } from '../../utils/builders';
import { EMOJI } from '../../config/defaults';
import { env } from '../../config';

const command: SlashCommand = {
  data: new SlashCommandBuilder()
    .setName('brand')
    .setDescription('Manage branding settings')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand((sub) =>
      sub
        .setName('set')
        .setDescription('Update a branding field')
        .addStringOption((opt) =>
          opt
            .setName('field')
            .setDescription('Field to update')
            .setRequired(true)
            .addChoices(
              { name: 'Host Name', value: 'hostName' },
              { name: 'Primary Color', value: 'primaryColor' },
              { name: 'Embed Color', value: 'embedColor' },
              { name: 'Footer Text', value: 'footerText' },
              { name: 'Author Name', value: 'authorName' },
              { name: 'Author Icon URL', value: 'authorIconUrl' },
              { name: 'Thumbnail URL', value: 'thumbnailUrl' },
              { name: 'Signature Text', value: 'signatureText' },
            )
        )
        .addStringOption((opt) =>
          opt.setName('value').setDescription('New value').setRequired(true)
        )
    )
    .addSubcommand((sub) => sub.setName('view').setDescription('View current branding settings')),

  module: 'admin',
  adminOnly: true,

  async execute(interaction: ChatInputCommandInteraction) {
    await interaction.deferReply({ ephemeral: true });
    const brand = await getBrandSettings();
    const sub = interaction.options.getSubcommand();

    if (sub === 'view') {
      const embed = buildEmbed(brand, {
        title: `${EMOJI.PANEL} Branding Settings`,
        fields: [
          { name: 'Host Name', value: brand.hostName, inline: true },
          { name: 'Primary Color', value: brand.primaryColor, inline: true },
          { name: 'Embed Color', value: brand.embedColor, inline: true },
          { name: 'Footer Text', value: brand.footerText, inline: true },
          { name: 'Author Name', value: brand.authorName, inline: true },
          { name: 'Author Icon', value: brand.authorIconUrl ?? 'Not set', inline: true },
          { name: 'Thumbnail', value: brand.thumbnailUrl ?? 'Not set', inline: true },
          { name: 'Signature', value: brand.signatureEnabled ? 'Enabled' : 'Disabled', inline: true },
        ],
        timestamp: true,
      });
      await interaction.editReply({ embeds: [embed] });
      return;
    }

    if (sub === 'set') {
      const field = interaction.options.getString('field', true);
      const value = interaction.options.getString('value', true);

      const validFields = [
        'hostName', 'primaryColor', 'embedColor', 'footerText',
        'authorName', 'authorIconUrl', 'thumbnailUrl', 'signatureText',
      ];

      if (!validFields.includes(field)) {
        await interaction.editReply({ embeds: [errorEmbed(brand, 'Invalid field.')] });
        return;
      }

      await prisma.guildSettings.update({
        where: { guildId: env.GUILD_ID },
        data: { [field]: value },
      });

      invalidateSettingsCache();

      await interaction.editReply({
        embeds: [successEmbed(brand, `Branding field \`${field}\` updated to: \`${value}\``)],
      });
    }
  },
};

export default command;

export const prefixCommand: PrefixCommand = {
  name: 'brand',
  aliases: ['brand'],
  description: 'Manage branding settings',
  adminOnly: true,
  async execute(message) {
    await message.reply('Use `/brand view` or `/brand set` to manage branding.');
  },
};
