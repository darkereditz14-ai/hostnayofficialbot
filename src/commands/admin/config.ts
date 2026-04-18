import { SlashCommandBuilder, ChatInputCommandInteraction, PermissionFlagsBits } from 'discord.js';
import { SlashCommand, PrefixCommand } from '../../types';
import { prisma } from '../../database/client';
import { getBrandSettings, isModuleEnabled, setModuleEnabled, invalidateSettingsCache, getGuildSettings } from '../../services/settings';
import { buildEmbed, errorEmbed, successEmbed } from '../../utils/builders';
import { EMOJI } from '../../config/defaults';
import { env } from '../../config';

const command: SlashCommand = {
  data: new SlashCommandBuilder()
    .setName('config')
    .setDescription('Configure bot settings')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommandGroup((grp) =>
      grp
        .setName('module')
        .setDescription('Enable or disable modules')
        .addSubcommand((sub) =>
          sub
            .setName('enable')
            .setDescription('Enable a module')
            .addStringOption((opt) =>
              opt.setName('name').setDescription('Module name').setRequired(true)
            )
        )
        .addSubcommand((sub) =>
          sub
            .setName('disable')
            .setDescription('Disable a module')
            .addStringOption((opt) =>
              opt.setName('name').setDescription('Module name').setRequired(true)
            )
        )
        .addSubcommand((sub) =>
          sub.setName('list').setDescription('List all module states')
        )
    )
    .addSubcommandGroup((grp) =>
      grp
        .setName('log')
        .setDescription('Configure log channels')
        .addSubcommand((sub) =>
          sub
            .setName('set')
            .setDescription('Set a log channel')
            .addStringOption((opt) =>
              opt
                .setName('type')
                .setDescription('Log channel type')
                .setRequired(true)
                .addChoices(
                  { name: 'Mod Logs', value: 'MOD_LOGS' },
                  { name: 'Payment Logs', value: 'PAYMENT_LOGS' },
                  { name: 'Service Logs', value: 'SERVICE_LOGS' },
                  { name: 'Ticket Logs', value: 'TICKET_LOGS' },
                  { name: 'Bot Logs', value: 'BOT_LOGS' },
                  { name: 'Security Logs', value: 'SECURITY_LOGS' },
                  { name: 'Announce Logs', value: 'ANNOUNCE_LOGS' },
                )
            )
            .addChannelOption((opt) =>
              opt.setName('channel').setDescription('Channel to use').setRequired(true)
            )
        )
    )
    .addSubcommandGroup((grp) =>
      grp
        .setName('prefix')
        .setDescription('Configure command prefix')
        .addSubcommand((sub) =>
          sub
            .setName('set')
            .setDescription('Set command prefix')
            .addStringOption((opt) =>
              opt.setName('prefix').setDescription('New prefix (1-3 chars)').setRequired(true).setMaxLength(3)
            )
        )
    ),

  module: 'admin',
  adminOnly: true,

  async execute(interaction: ChatInputCommandInteraction) {
    await interaction.deferReply({ ephemeral: true });
    const brand = await getBrandSettings();

    const group = interaction.options.getSubcommandGroup();
    const sub = interaction.options.getSubcommand();

    if (group === 'module') {
      if (sub === 'list') {
        const settings = await getGuildSettings();
        const flags = settings.featureFlags;
        const embed = buildEmbed(brand, {
          title: `${EMOJI.MENU} Module States`,
          description: flags.length
            ? flags.map((f) => `${f.enabled ? EMOJI.ONLINE : EMOJI.OFFLINE} \`${f.module}\``).join('\n')
            : 'No modules have been explicitly configured. All modules are enabled by default.',
          timestamp: true,
        });
        await interaction.editReply({ embeds: [embed] });
        return;
      }

      const moduleName = interaction.options.getString('name', true);
      const enabled = sub === 'enable';
      await setModuleEnabled(moduleName, enabled);

      await interaction.editReply({
        embeds: [successEmbed(brand, `Module \`${moduleName}\` has been **${enabled ? 'enabled' : 'disabled'}**.`)],
      });
    }

    if (group === 'log') {
      if (sub === 'set') {
        const type = interaction.options.getString('type', true);
        const channel = interaction.options.getChannel('channel', true);

        await prisma.logChannel.upsert({
          where: { guildId_type: { guildId: env.GUILD_ID, type: type as any } },
          create: { guildId: env.GUILD_ID, type: type as any, channelId: channel.id },
          update: { channelId: channel.id },
        });

        await interaction.editReply({
          embeds: [successEmbed(brand, `Log channel for **${type}** set to <#${channel.id}>.`)],
        });
      }
    }

    if (group === 'prefix') {
      if (sub === 'set') {
        const prefix = interaction.options.getString('prefix', true);
        await prisma.guildSettings.update({
          where: { guildId: env.GUILD_ID },
          data: { commandPrefix: prefix },
        });
        invalidateSettingsCache();

        await interaction.editReply({
          embeds: [successEmbed(brand, `Command prefix updated to \`${prefix}\`.`)],
        });
      }
    }
  },
};

export default command;

export const prefixCommand: PrefixCommand = {
  name: 'config',
  aliases: ['cfg'],
  description: 'Configure bot settings',
  adminOnly: true,
  async execute(message) {
    await message.reply('Use `/config` for the full config command.');
  },
};
