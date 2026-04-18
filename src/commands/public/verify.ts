import { SlashCommandBuilder, ChatInputCommandInteraction } from 'discord.js';
import { SlashCommand, PrefixCommand } from '../../types';
import { prisma } from '../../database/client';
import { getBrandSettings } from '../../services/settings';
import { buildEmbed, errorEmbed, successEmbed } from '../../utils/builders';
import { EMOJI } from '../../config/defaults';
import { findOrCreateUser } from '../../repositories/user.repository';
import { env } from '../../config';

const command: SlashCommand = {
  data: new SlashCommandBuilder()
    .setName('verify')
    .setDescription('Verify your account to access the server')
    .addSubcommand((sub) => sub.setName('me').setDescription('Verify yourself'))
    .addSubcommand((sub) =>
      sub
        .setName('panel')
        .setDescription('Post the verification panel (admin only)')
    ),

  module: 'verification',
  cooldown: 30,

  async execute(interaction: ChatInputCommandInteraction) {
    await interaction.deferReply({ ephemeral: true });
    const brand = await getBrandSettings();
    const sub = interaction.options.getSubcommand();

    const user = await findOrCreateUser(interaction.user.id, interaction.user.username);

    if (sub === 'me') {
      const config = await prisma.verificationConfig.findUnique({
        where: { guildId: env.GUILD_ID },
      });
      if (!config?.enabled) {
        await interaction.editReply({ embeds: [buildEmbed(brand, { description: 'Verification is not enabled on this server.' })] });
        return;
      }

      const record = await prisma.verificationRecord.findUnique({ where: { userId: user.id } });

      if (record?.verified) {
        await interaction.editReply({
          embeds: [buildEmbed(brand, { description: `${EMOJI.SUCCESS} You are already verified!` })],
        });
        return;
      }

      // Account age check
      if (config.requireAccountAge) {
        const accountAgeDays = Math.floor((Date.now() - interaction.user.createdTimestamp) / (1000 * 60 * 60 * 24));
        if (accountAgeDays < config.minAccountAgeDays) {
          await interaction.editReply({
            embeds: [
              errorEmbed(
                brand,
                `Your account must be at least **${config.minAccountAgeDays} days** old to verify. Your account is ${accountAgeDays} days old.`,
              ),
            ],
          });
          return;
        }
      }

      const member = interaction.guild?.members.cache.get(interaction.user.id);
      if (!member) return;

      // Assign verified role
      if (config.verifiedRoleId) {
        await member.roles.add(config.verifiedRoleId).catch(() => {});
      }
      if (config.memberRoleId) {
        await member.roles.add(config.memberRoleId).catch(() => {});
      }
      // Remove unverified role
      if (config.unverifiedRoleId) {
        await member.roles.remove(config.unverifiedRoleId).catch(() => {});
      }

      // Update record
      await prisma.verificationRecord.upsert({
        where: { userId: user.id },
        create: {
          userId: user.id,
          guildId: env.GUILD_ID,
          verified: true,
          verifiedAt: new Date(),
          tosAccepted: true,
        },
        update: {
          verified: true,
          verifiedAt: new Date(),
          tosAccepted: true,
        },
      });

      await prisma.tosAcceptance.create({
        data: { userId: user.id, guildId: env.GUILD_ID },
      });

      await interaction.editReply({
        embeds: [successEmbed(brand, `${EMOJI.SUCCESS} You have been verified! Welcome to ${interaction.guild?.name}.`)],
      });
    }

    if (sub === 'panel') {
      const member = interaction.guild?.members.cache.get(interaction.user.id);
      const { isAdmin } = await import('../../permissions');
      if (!member || !isAdmin(member)) {
        await interaction.editReply({ embeds: [errorEmbed(brand, 'Admin only.')] });
        return;
      }

      const { primaryButton, row } = await import('../../utils/builders');
      const embed = buildEmbed(brand, {
        title: `${EMOJI.SUCCESS} Verification`,
        description: [
          `Welcome to **${interaction.guild?.name}**!`,
          '',
          `To gain access to the server, please click the **Verify** button below.`,
          `By verifying, you agree to our server rules and Terms of Service.`,
        ].join('\n'),
        color: 0x2e7d32,
      });

      const verifyBtn = row(primaryButton('verify:button', 'Verify Me', EMOJI.SUCCESS));

      await interaction.channel?.send({ embeds: [embed], components: [verifyBtn] });
      await interaction.editReply({ embeds: [successEmbed(brand, 'Verification panel posted.')] });
    }
  },
};

export default command;

export const prefixCommand: PrefixCommand = {
  name: 'verify',
  aliases: ['verify'],
  description: 'Verify your account',
  async execute(message) {
    await message.reply('Use `/verify me` to verify your account.');
  },
};
