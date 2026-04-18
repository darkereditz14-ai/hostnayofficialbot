import { SlashCommandBuilder, ChatInputCommandInteraction } from 'discord.js';
import { SlashCommand, PrefixCommand } from '../../types';
import { prisma } from '../../database/client';
import { getBrandSettings } from '../../services/settings';
import { buildEmbed } from '../../utils/builders';
import { EMOJI } from '../../config/defaults';
import { findOrCreateUser } from '../../repositories/user.repository';
import { env } from '../../config';

const command: SlashCommand = {
  data: new SlashCommandBuilder()
    .setName('service')
    .setDescription('Manage your hosting services')
    .addSubcommand((sub) =>
      sub.setName('list').setDescription('View all your active services')
    )
    .addSubcommand((sub) =>
      sub
        .setName('manage')
        .setDescription('Manage a service')
        .addStringOption((opt) =>
          opt.setName('id').setDescription('Service ID').setRequired(true)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('info')
        .setDescription('View service details')
        .addStringOption((opt) =>
          opt.setName('id').setDescription('Service ID').setRequired(true)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('renew')
        .setDescription('Request a service renewal')
        .addStringOption((opt) =>
          opt.setName('id').setDescription('Service ID').setRequired(true)
        )
    ),

  module: 'hosting',
  cooldown: 5,

  async execute(interaction: ChatInputCommandInteraction) {
    await interaction.deferReply({ ephemeral: true });

    const brand = await getBrandSettings();
    const user = await findOrCreateUser(
      interaction.user.id,
      interaction.user.username,
      interaction.user.displayAvatarURL(),
    );

    const sub = interaction.options.getSubcommand();

    if (sub === 'list') {
      const services = await prisma.service.findMany({
        where: { userId: user.id, status: { not: 'TERMINATED' } },
        include: { plan: true },
        orderBy: { createdAt: 'desc' },
      });

      if (!services.length) {
        await interaction.editReply({
          embeds: [buildEmbed(brand, {
            title: `${EMOJI.HOST} My Services`,
            description: "You don't have any active services. Use `/store` to order one!",
          })],
        });
        return;
      }

      const statusEmoji: Record<string, string> = {
        ACTIVE: EMOJI.ONLINE,
        SUSPENDED: EMOJI.WARNING,
        EXPIRED: EMOJI.OFFLINE,
        TERMINATED: EMOJI.FAILED,
        PENDING: EMOJI.PENDING,
        MAINTENANCE: EMOJI.IDLE,
      };

      const embed = buildEmbed(brand, {
        title: `${EMOJI.HOST} My Services`,
        fields: services.map((s) => ({
          name: `${statusEmoji[s.status] ?? '•'} ${s.planName} — \`${s.serviceId}\``,
          value: [
            `Status: **${s.status}**`,
            `Expires: **${s.expiresAt.toLocaleDateString()}**`,
            s.ipAddress ? `IP: \`${s.ipAddress}\`` : '',
            s.hostname ? `Host: \`${s.hostname}\`` : '',
          ].filter(Boolean).join(' | '),
          inline: false,
        })),
        timestamp: true,
      });

      await interaction.editReply({ embeds: [embed] });
    }

    if (sub === 'info' || sub === 'manage') {
      const serviceId = interaction.options.getString('id', true);
      const service = await prisma.service.findFirst({
        where: { serviceId, userId: user.id },
        include: { plan: true },
      });

      if (!service) {
        await interaction.editReply({
          embeds: [buildEmbed(brand, { title: `${EMOJI.FAILED} Not Found`, description: 'Service not found.' })],
        });
        return;
      }

      const embed = buildEmbed(brand, {
        title: `${EMOJI.HOST} Service: ${service.planName}`,
        fields: [
          { name: 'Service ID', value: `\`${service.serviceId}\``, inline: true },
          { name: 'Status', value: service.status, inline: true },
          { name: 'Provider', value: service.provider, inline: true },
          { name: 'Billing', value: service.billingCycle, inline: true },
          { name: 'Expires', value: service.expiresAt.toLocaleDateString(), inline: true },
          { name: 'Auto-Renew', value: service.autoRenew ? 'Yes' : 'No', inline: true },
          ...(service.ipAddress ? [{ name: 'IP Address', value: `\`${service.ipAddress}\``, inline: true }] : []),
          ...(service.hostname ? [{ name: 'Hostname', value: `\`${service.hostname}\``, inline: true }] : []),
          ...(service.location ? [{ name: 'Location', value: service.location, inline: true }] : []),
        ],
        timestamp: true,
      });

      await interaction.editReply({ embeds: [embed] });
    }

    if (sub === 'renew') {
      const serviceId = interaction.options.getString('id', true);
      const service = await prisma.service.findFirst({
        where: { serviceId, userId: user.id },
      });

      if (!service) {
        await interaction.editReply({
          embeds: [buildEmbed(brand, { title: `${EMOJI.FAILED} Not Found`, description: 'Service not found.' })],
        });
        return;
      }

      // Create renewal invoice
      const embed = buildEmbed(brand, {
        title: `${EMOJI.RENEW} Renewal Request`,
        description: `To renew **${service.planName}** (\`${service.serviceId}\`), please pay the renewal fee.\nOpen a ticket or use \`/pay\` to proceed.`,
        timestamp: true,
      });

      await interaction.editReply({ embeds: [embed] });
    }
  },
};

export default command;

export const prefixCommand: PrefixCommand = {
  name: 'service',
  aliases: ['srv'],
  description: 'Manage your hosting services',
  async execute(message, args) {
    const brand = await getBrandSettings();
    const embed = buildEmbed(brand, {
      title: `${EMOJI.HOST} Services`,
      description: 'Use `/service list` to view your services.',
    });
    await message.reply({ embeds: [embed] });
  },
};
