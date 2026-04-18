import {
  SlashCommandBuilder,
  ChatInputCommandInteraction,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  EmbedBuilder,
  ActionRowBuilder,
} from 'discord.js';
import { SlashCommand, PrefixCommand } from '../../types';
import { getBrandSettings } from '../../services/settings';
import { buildEmbed, selectRow } from '../../utils/builders';
import { EMOJI, COLORS } from '../../config/defaults';
import { HoshnayClient } from '../../core/client';

const MODULES = [
  { id: 'hosting', label: '🖥️ Hosting', desc: 'Service management, plans, renewals, migrations' },
  { id: 'payments', label: '💳 Payments', desc: 'Invoices, payment proof, refunds, wallet' },
  { id: 'tickets', label: '🎫 Tickets', desc: 'Support tickets, categories, SLA' },
  { id: 'rewards', label: '🎁 Rewards', desc: 'Invites, messages, voice, boost rewards' },
  { id: 'affiliate', label: '🤝 Affiliate', desc: 'Affiliate system, referrals, commissions' },
  { id: 'giveaways', label: '🎉 Giveaways', desc: 'Giveaway commands and requirements' },
  { id: 'community', label: '💬 Community', desc: 'Roles, verification, reviews, suggestions' },
  { id: 'moderation', label: '🛡️ Moderation', desc: 'Warnings, bans, mutes, modlogs' },
  { id: 'fun', label: '🎭 Fun', desc: 'Leveling, daily claims, economy, games' },
  { id: 'admin', label: '⚙️ Admin', desc: 'Config, branding, modules, templates' },
  { id: 'utility', label: '🔧 Utility', desc: 'Status, changelog, quotes, onboarding' },
  { id: 'security', label: '🔒 Security', desc: 'Automod, anti-nuke, raid mode, verification' },
];

const HELP_PAGES: Record<string, { title: string; fields: { name: string; value: string }[] }> = {
  hosting: {
    title: '🖥️ Hosting Commands',
    fields: [
      { name: '/service list', value: 'View all your active services' },
      { name: '/service manage <id>', value: 'Manage a service (start/stop/restart/backup)' },
      { name: '/service renew <id>', value: 'Renew a service manually' },
      { name: '/order <plan>', value: 'Place a new hosting order' },
      { name: '/plans', value: 'Browse available hosting plans' },
      { name: '/store', value: 'Open the full store panel' },
      { name: '/quote', value: 'Request a custom quote' },
    ],
  },
  payments: {
    title: '💳 Payment Commands',
    fields: [
      { name: '/pay <invoice-id>', value: 'Get payment instructions for an invoice' },
      { name: '/invoice list', value: 'View your invoice history' },
      { name: '/proof submit', value: 'Submit payment proof for verification' },
      { name: '/wallet', value: 'Check your wallet balance and history' },
      { name: '/coupon <code>', value: 'Apply a coupon code to an order' },
    ],
  },
  tickets: {
    title: '🎫 Ticket Commands',
    fields: [
      { name: '/ticket open', value: 'Open a new support ticket' },
      { name: '/ticket close', value: 'Close the current ticket' },
      { name: '/ticket reopen', value: 'Reopen a closed ticket' },
      { name: '/ticket-admin list', value: 'List all open tickets (staff)' },
      { name: '/ticket-admin category add', value: 'Add a new ticket category (admin)' },
    ],
  },
  rewards: {
    title: '🎁 Reward Commands',
    fields: [
      { name: '/rewards check', value: 'Check your pending rewards' },
      { name: '/claim', value: 'Claim available rewards' },
      { name: '/invites', value: 'View your invite stats and rewards' },
      { name: '/messages', value: 'View your message stats' },
      { name: '/voice', value: 'View your voice activity stats' },
    ],
  },
  affiliate: {
    title: '🤝 Affiliate Commands',
    fields: [
      { name: '/affiliate dashboard', value: 'View your affiliate stats and code' },
      { name: '/affiliate code', value: 'Get your unique referral code' },
      { name: '/affiliate history', value: 'View your referral history' },
      { name: '/affiliate payout', value: 'Request a payout' },
    ],
  },
  moderation: {
    title: '🛡️ Moderation Commands',
    fields: [
      { name: '/warn <user> <reason>', value: 'Issue a warning to a user' },
      { name: '/ban <user> <reason>', value: 'Ban a user from the server' },
      { name: '/kick <user> <reason>', value: 'Kick a user from the server' },
      { name: '/timeout <user> <duration>', value: 'Timeout a user' },
      { name: '/mute <user>', value: 'Mute a user (remove message perms)' },
      { name: '/modlogs <user>', value: 'View a user\'s moderation history' },
      { name: '/purge <amount>', value: 'Bulk delete messages' },
    ],
  },
  admin: {
    title: '⚙️ Admin Commands',
    fields: [
      { name: '/config module <name> <toggle>', value: 'Enable or disable a module' },
      { name: '/brand set <field> <value>', value: 'Update branding settings' },
      { name: '/template create', value: 'Create a message template' },
      { name: '/announce', value: 'Post a branded announcement' },
      { name: '/dmall', value: 'DM a group of users (rate-limited)' },
      { name: '/discordservercreate', value: 'Run the server setup wizard' },
    ],
  },
  security: {
    title: '🔒 Security Commands',
    fields: [
      { name: '/automod config', value: 'Configure automod settings' },
      { name: '/antinuke config', value: 'Configure anti-nuke thresholds' },
      { name: '/verify panel', value: 'Set up the verification panel' },
      { name: '/raidmode toggle', value: 'Toggle raid mode on/off' },
      { name: '/rolesync', value: 'Sync and fix role permissions' },
    ],
  },
};

const command: SlashCommand = {
  data: new SlashCommandBuilder()
    .setName('help')
    .setDescription('Browse all Hostnay bot commands')
    .addStringOption((opt) =>
      opt
        .setName('module')
        .setDescription('Get help for a specific module')
        .addChoices(...MODULES.map((m) => ({ name: m.label, value: m.id })))
    ),

  async execute(interaction: ChatInputCommandInteraction) {
    const brand = await getBrandSettings();
    const moduleId = interaction.options.getString('module');

    if (moduleId && HELP_PAGES[moduleId]) {
      const page = HELP_PAGES[moduleId];
      const embed = buildEmbed(brand, {
        title: page.title,
        fields: page.fields.map((f) => ({ name: `\`${f.name}\``, value: f.value, inline: false })),
        thumbnail: brand.thumbnailUrl,
        timestamp: true,
      });
      await interaction.reply({ embeds: [embed], ephemeral: true });
      return;
    }

    // Main help menu
    const embed = buildEmbed(brand, {
      title: `${EMOJI.HOME} ${brand.hostName} — Command Help`,
      description: `Welcome! Use the dropdown below to browse commands by module.\nPrefix: \`${process.env.COMMAND_PREFIX ?? ','}\` • Slash commands: start with \`/\``,
      thumbnail: brand.thumbnailUrl,
      timestamp: true,
    });

    embed.addFields(
      MODULES.map((m) => ({
        name: m.label,
        value: m.desc,
        inline: true,
      })),
    );

    const select = new StringSelectMenuBuilder()
      .setCustomId('help:module')
      .setPlaceholder('Select a module to view commands...')
      .addOptions(
        MODULES.map((m) =>
          new StringSelectMenuOptionBuilder()
            .setLabel(m.label)
            .setValue(m.id)
            .setDescription(m.desc),
        ),
      );

    await interaction.reply({
      embeds: [embed],
      components: [selectRow(select)],
      ephemeral: true,
    });
  },
};

export default command;

export const prefixCommand: PrefixCommand = {
  name: 'help',
  aliases: ['h'],
  description: 'Browse all Hostnay bot commands',
  async execute(message, args) {
    const brand = await getBrandSettings();
    const moduleId = args[0]?.toLowerCase();

    if (moduleId && HELP_PAGES[moduleId]) {
      const page = HELP_PAGES[moduleId];
      const embed = buildEmbed(brand, {
        title: page.title,
        fields: page.fields.map((f) => ({ name: `\`${f.name}\``, value: f.value, inline: false })),
      });
      await message.reply({ embeds: [embed] });
      return;
    }

    const embed = buildEmbed(brand, {
      title: `${EMOJI.HOME} ${brand.hostName} — Command Help`,
      description: `Use \`/help <module>\` for detailed help. Available modules:\n${MODULES.map((m) => `${m.label} — ${m.desc}`).join('\n')}`,
    });
    await message.reply({ embeds: [embed] });
  },
};
