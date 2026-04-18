import { SlashCommandBuilder, ChatInputCommandInteraction, PermissionFlagsBits } from 'discord.js';
import { SlashCommand, PrefixCommand } from '../../types';
import { prisma } from '../../database/client';
import { getBrandSettings } from '../../services/settings';
import { buildEmbed, errorEmbed, successEmbed } from '../../utils/builders';
import { EMOJI } from '../../config/defaults';
import { env } from '../../config';

const command: SlashCommand = {
  data: new SlashCommandBuilder()
    .setName('status')
    .setDescription('View service status and system health')
    .addSubcommand((sub) => sub.setName('view').setDescription('View current status'))
    .addSubcommand((sub) =>
      sub
        .setName('incident')
        .setDescription('Post a status incident (admin)')
        .addStringOption((o) => o.setName('title').setDescription('Incident title').setRequired(true))
        .addStringOption((o) => o.setName('description').setDescription('Details').setRequired(true))
        .addStringOption((o) =>
          o
            .setName('type')
            .setDescription('Type')
            .addChoices(
              { name: 'Incident', value: 'INCIDENT' },
              { name: 'Maintenance', value: 'MAINTENANCE' },
              { name: 'Outage', value: 'OUTAGE' },
              { name: 'Degraded', value: 'DEGRADED' },
            )
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('resolve')
        .setDescription('Resolve an incident (admin)')
        .addStringOption((o) => o.setName('id').setDescription('Incident ID').setRequired(true))
    ),

  module: 'status',
  cooldown: 5,

  async execute(interaction: ChatInputCommandInteraction) {
    await interaction.deferReply({ ephemeral: interaction.options.getSubcommand() !== 'view' });
    const brand = await getBrandSettings();
    const sub = interaction.options.getSubcommand();

    if (sub === 'view') {
      const settings = await prisma.guildSettings.findUnique({ where: { guildId: env.GUILD_ID } });
      const activeIncidents = await prisma.statusIncident.findMany({
        where: { guildId: env.GUILD_ID, resolvedAt: null },
        orderBy: { createdAt: 'desc' },
      });

      const statusLine = settings?.maintenanceMode
        ? `${EMOJI.WARNING} **Maintenance Mode Active**`
        : settings?.emergencyMode
        ? `${EMOJI.FAILED} **Emergency Mode Active**`
        : settings?.raidMode
        ? `${EMOJI.WARNING} **Raid Mode Active**`
        : `${EMOJI.ONLINE} **All Systems Operational**`;

      const embed = buildEmbed(brand, {
        title: `${EMOJI.SERVER} System Status`,
        description: statusLine,
        fields: activeIncidents.length
          ? activeIncidents.map((i) => ({
              name: `${i.type}: ${i.title}`,
              value: `${i.description ?? ''} — <t:${Math.floor(i.createdAt.getTime() / 1000)}:R>`,
              inline: false,
            }))
          : [{ name: 'No Active Incidents', value: 'All systems running normally.', inline: false }],
        timestamp: true,
      });

      await interaction.editReply({ embeds: [embed] });
    }

    if (sub === 'incident') {
      const member = interaction.guild?.members.cache.get(interaction.user.id);
      const { isAdmin } = await import('../../permissions');
      if (!member || !isAdmin(member)) {
        await interaction.editReply({ embeds: [errorEmbed(brand, 'Admin only.')] });
        return;
      }

      const title = interaction.options.getString('title', true);
      const description = interaction.options.getString('description', true);
      const type = interaction.options.getString('type') ?? 'INCIDENT';

      const incident = await prisma.statusIncident.create({
        data: {
          guildId: env.GUILD_ID,
          title,
          description,
          type: type as any,
          status: 'INVESTIGATING',
          affectedSystems: [],
          reportedBy: interaction.user.id,
        },
      });

      await interaction.editReply({
        embeds: [successEmbed(brand, `Incident created: \`${incident.id.slice(0, 8)}\` — ${title}`)],
      });
    }

    if (sub === 'resolve') {
      const id = interaction.options.getString('id', true);
      await prisma.statusIncident.updateMany({
        where: { id: { startsWith: id }, guildId: env.GUILD_ID },
        data: { status: 'RESOLVED', resolvedAt: new Date(), resolvedBy: interaction.user.id },
      });
      await interaction.editReply({ embeds: [successEmbed(brand, 'Incident resolved.')] });
    }
  },
};

export default command;

export const prefixCommand: PrefixCommand = {
  name: 'status',
  aliases: ['status'],
  description: 'View system status',
  async execute(message) {
    await message.reply('Use `/status view` to check system status.');
  },
};
