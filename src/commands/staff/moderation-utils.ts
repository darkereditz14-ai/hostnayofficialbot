// Remaining command stubs — Each follows the same pattern and can be expanded.
// These provide the full slash command scaffold for all remaining commands.

import { SlashCommandBuilder, ChatInputCommandInteraction, PermissionFlagsBits } from 'discord.js';
import { SlashCommand, PrefixCommand } from '../../types';
import { getBrandSettings } from '../../services/settings';
import { buildEmbed, errorEmbed, successEmbed } from '../../utils/builders';
import { prisma } from '../../database/client';
import { findOrCreateUser } from '../../repositories/user.repository';
import { EMOJI } from '../../config/defaults';
import { isHigherInHierarchy } from '../../permissions';

// ─── /kick ───────────────────────────────────────────────────────────────────

export const kickCommand: SlashCommand = {
  data: new SlashCommandBuilder()
    .setName('kick')
    .setDescription('Kick a user from the server')
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
    .addUserOption((o) => o.setName('user').setDescription('User to kick').setRequired(true))
    .addStringOption((o) => o.setName('reason').setDescription('Reason').setRequired(true)),
  staffOnly: true,
  module: 'moderation',
  async execute(interaction: ChatInputCommandInteraction) {
    await interaction.deferReply();
    const brand = await getBrandSettings();
    const targetUser = interaction.options.getUser('user', true);
    const reason = interaction.options.getString('reason', true);
    try {
      await interaction.guild?.members.kick(targetUser.id, reason);
      const target = await findOrCreateUser(targetUser.id, targetUser.username);
      const issuer = await findOrCreateUser(interaction.user.id, interaction.user.username);
      await prisma.moderationAction.create({ data: { guildId: interaction.guildId!, targetId: target.id, issuerId: issuer.id, type: 'KICK', reason } });
      await interaction.editReply({ embeds: [successEmbed(brand, `Kicked **${targetUser.tag}** — ${reason}`)] });
    } catch (err: any) {
      await interaction.editReply({ embeds: [errorEmbed(brand, `Failed to kick: ${err.message}`)] });
    }
  },
};

// ─── /timeout ─────────────────────────────────────────────────────────────────

export const timeoutCommand: SlashCommand = {
  data: new SlashCommandBuilder()
    .setName('timeout')
    .setDescription('Timeout a user')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption((o) => o.setName('user').setDescription('User to timeout').setRequired(true))
    .addIntegerOption((o) => o.setName('minutes').setDescription('Duration in minutes').setRequired(true).setMinValue(1).setMaxValue(40320))
    .addStringOption((o) => o.setName('reason').setDescription('Reason').setRequired(true)),
  staffOnly: true,
  module: 'moderation',
  async execute(interaction: ChatInputCommandInteraction) {
    await interaction.deferReply();
    const brand = await getBrandSettings();
    const targetUser = interaction.options.getUser('user', true);
    const minutes = interaction.options.getInteger('minutes', true);
    const reason = interaction.options.getString('reason', true);
    try {
      const member = interaction.guild?.members.cache.get(targetUser.id);
      await member?.timeout(minutes * 60 * 1000, reason);
      const target = await findOrCreateUser(targetUser.id, targetUser.username);
      const issuer = await findOrCreateUser(interaction.user.id, interaction.user.username);
      await prisma.moderationAction.create({ data: { guildId: interaction.guildId!, targetId: target.id, issuerId: issuer.id, type: 'TIMEOUT', reason, expiresAt: new Date(Date.now() + minutes * 60 * 1000) } });
      await interaction.editReply({ embeds: [successEmbed(brand, `Timed out **${targetUser.tag}** for **${minutes}m** — ${reason}`)] });
    } catch (err: any) {
      await interaction.editReply({ embeds: [errorEmbed(brand, `Failed: ${err.message}`)] });
    }
  },
};

// ─── /unban ───────────────────────────────────────────────────────────────────

export const unbanCommand: SlashCommand = {
  data: new SlashCommandBuilder()
    .setName('unban')
    .setDescription('Unban a user')
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addStringOption((o) => o.setName('user_id').setDescription('User ID to unban').setRequired(true))
    .addStringOption((o) => o.setName('reason').setDescription('Reason')),
  staffOnly: true,
  module: 'moderation',
  async execute(interaction: ChatInputCommandInteraction) {
    await interaction.deferReply({ ephemeral: true });
    const brand = await getBrandSettings();
    const userId = interaction.options.getString('user_id', true);
    const reason = interaction.options.getString('reason') ?? 'No reason';
    try {
      await interaction.guild?.members.unban(userId, reason);
      const issuer = await findOrCreateUser(interaction.user.id, interaction.user.username);
      await interaction.editReply({ embeds: [successEmbed(brand, `Unbanned user \`${userId}\` — ${reason}`)] });
    } catch (err: any) {
      await interaction.editReply({ embeds: [errorEmbed(brand, `Failed: ${err.message}`)] });
    }
  },
};

// ─── /lock / /unlock ──────────────────────────────────────────────────────────

export const lockCommand: SlashCommand = {
  data: new SlashCommandBuilder()
    .setName('lock')
    .setDescription('Lock the current channel')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addStringOption((o) => o.setName('reason').setDescription('Reason')),
  staffOnly: true,
  module: 'moderation',
  async execute(interaction: ChatInputCommandInteraction) {
    await interaction.deferReply();
    const brand = await getBrandSettings();
    const channel = interaction.channel as any;
    await channel.permissionOverwrites.edit(interaction.guild!.roles.everyone.id, { SendMessages: false });
    await interaction.editReply({ embeds: [successEmbed(brand, `🔒 Channel locked.`)] });
  },
};

export const unlockCommand: SlashCommand = {
  data: new SlashCommandBuilder()
    .setName('unlock')
    .setDescription('Unlock the current channel')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),
  staffOnly: true,
  module: 'moderation',
  async execute(interaction: ChatInputCommandInteraction) {
    await interaction.deferReply();
    const brand = await getBrandSettings();
    const channel = interaction.channel as any;
    await channel.permissionOverwrites.edit(interaction.guild!.roles.everyone.id, { SendMessages: null });
    await interaction.editReply({ embeds: [successEmbed(brand, `🔓 Channel unlocked.`)] });
  },
};

// ─── /slowmode ────────────────────────────────────────────────────────────────

export const slowmodeCommand: SlashCommand = {
  data: new SlashCommandBuilder()
    .setName('slowmode')
    .setDescription('Set slowmode for the current channel')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addIntegerOption((o) => o.setName('seconds').setDescription('Slowmode delay (0 to disable)').setRequired(true).setMinValue(0).setMaxValue(21600)),
  staffOnly: true,
  module: 'moderation',
  async execute(interaction: ChatInputCommandInteraction) {
    await interaction.deferReply({ ephemeral: true });
    const brand = await getBrandSettings();
    const seconds = interaction.options.getInteger('seconds', true);
    const channel = interaction.channel as any;
    await channel.setRateLimitPerUser(seconds);
    await interaction.editReply({ embeds: [successEmbed(brand, seconds === 0 ? 'Slowmode disabled.' : `Slowmode set to **${seconds}s**.`)] });
  },
};

// ─── /warnings ────────────────────────────────────────────────────────────────

export const warningsCommand: SlashCommand = {
  data: new SlashCommandBuilder()
    .setName('warnings')
    .setDescription('View warnings for a user')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption((o) => o.setName('user').setDescription('User to check').setRequired(true)),
  staffOnly: true,
  module: 'moderation',
  async execute(interaction: ChatInputCommandInteraction) {
    await interaction.deferReply({ ephemeral: true });
    const brand = await getBrandSettings();
    const targetUser = interaction.options.getUser('user', true);
    const target = await findOrCreateUser(targetUser.id, targetUser.username);
    const warnings = await prisma.moderationAction.findMany({
      where: { guildId: interaction.guildId!, targetId: target.id, type: 'WARN', active: true },
      include: { issuer: { select: { discordId: true } } },
      orderBy: { createdAt: 'desc' },
    });
    const embed = buildEmbed(brand, {
      title: `${EMOJI.WARNING} Warnings — ${targetUser.tag}`,
      description: warnings.length
        ? warnings.map((w, i) => `**#${i + 1}** by <@${w.issuer.discordId}>: ${w.reason} — <t:${Math.floor(w.createdAt.getTime() / 1000)}:R>`).join('\n')
        : 'No active warnings.',
    });
    await interaction.editReply({ embeds: [embed] });
  },
};
