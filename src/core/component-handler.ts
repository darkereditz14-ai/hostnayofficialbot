import {
  Interaction,
  ChatInputCommandInteraction,
  ButtonInteraction,
  StringSelectMenuInteraction,
  ModalSubmitInteraction,
  AutocompleteInteraction,
} from 'discord.js';
import { HoshnayClient } from './client';
import { getBrandSettings } from '../services/settings';
import { isOwner, isAdmin, isStaff } from '../permissions';
import { errorEmbed } from '../utils/builders';
import { isBlacklisted } from '../repositories/user.repository';
import { createLogger } from '../logging';
import { env } from '../config';

const log = createLogger('interaction-handler');

const COOLDOWN_OVERRIDES = new Set(['help', 'status']);

export async function handleInteraction(interaction: Interaction, client: HoshnayClient): Promise<void> {
  try {
    if (interaction.isChatInputCommand()) {
      await handleSlashCommand(interaction, client);
    } else if (interaction.isAutocomplete()) {
      await handleAutocomplete(interaction, client);
    } else if (interaction.isButton()) {
      await handleButton(interaction, client);
    } else if (interaction.isStringSelectMenu()) {
      await handleSelect(interaction, client);
    } else if (interaction.isModalSubmit()) {
      await handleModal(interaction, client);
    }
  } catch (err) {
    log.error(err, 'Unhandled interaction error');
  }
}

async function handleSlashCommand(interaction: ChatInputCommandInteraction, client: HoshnayClient): Promise<void> {
  const command = client.slashCommands.get(interaction.commandName);
  if (!command) return;

  if (!interaction.guildId || interaction.guildId !== env.GUILD_ID) {
    await interaction.reply({ content: 'This bot is for one server only.', ephemeral: true });
    return;
  }

  const brand = await getBrandSettings();

  // Blacklist check
  if (await isBlacklisted(interaction.user.id)) {
    await interaction.reply({
      embeds: [errorEmbed(brand, 'You are blacklisted from using this bot.')],
      ephemeral: true,
    });
    return;
  }

  // Permission checks
  const member = interaction.guild?.members.cache.get(interaction.user.id);
  if (!member) return;

  if (command.ownerOnly && !isOwner(interaction.user.id)) {
    await interaction.reply({ embeds: [errorEmbed(brand, 'This command is restricted to the bot owner.')], ephemeral: true });
    return;
  }

  if (command.adminOnly && !isAdmin(member)) {
    await interaction.reply({ embeds: [errorEmbed(brand, 'You need Administrator permissions to use this command.')], ephemeral: true });
    return;
  }

  if (command.staffOnly && !(await isStaff(member))) {
    await interaction.reply({ embeds: [errorEmbed(brand, 'This command is restricted to staff members.')], ephemeral: true });
    return;
  }

  // Cooldown check
  if (command.cooldown && !COOLDOWN_OVERRIDES.has(command.data.name)) {
    if (!client.cooldowns.has(command.data.name)) {
      client.cooldowns.set(command.data.name, new Map());
    }
    const timestamps = client.cooldowns.get(command.data.name)!;
    const now = Date.now();
    const cooldownMs = command.cooldown * 1000;
    const expiration = (timestamps.get(interaction.user.id) ?? 0) + cooldownMs;

    if (now < expiration) {
      const remaining = ((expiration - now) / 1000).toFixed(1);
      await interaction.reply({
        embeds: [errorEmbed(brand, `Please wait **${remaining}s** before using this command again.`)],
        ephemeral: true,
      });
      return;
    }
    timestamps.set(interaction.user.id, now);
  }

  try {
    await command.execute(interaction, client);
  } catch (err) {
    log.error(err, `Error executing /${interaction.commandName}`);
    const reply = {
      embeds: [errorEmbed(brand, 'An unexpected error occurred. Please try again or contact staff.')],
      ephemeral: true,
    };
    if (interaction.replied || interaction.deferred) {
      await interaction.followUp(reply);
    } else {
      await interaction.reply(reply);
    }
  }
}

async function handleAutocomplete(interaction: AutocompleteInteraction, client: HoshnayClient): Promise<void> {
  const command = client.slashCommands.get(interaction.commandName);
  if (!command?.autocomplete) return;
  try {
    await command.autocomplete(interaction, client);
  } catch (err) {
    log.error(err, `Autocomplete error: ${interaction.commandName}`);
  }
}

async function handleButton(interaction: ButtonInteraction, client: HoshnayClient): Promise<void> {
  const [prefix] = interaction.customId.split(':');
  const handler =
    client.buttonHandlers.get(interaction.customId) ?? client.buttonHandlers.get(prefix + ':');
  if (!handler) return;
  try {
    await handler(interaction);
  } catch (err) {
    log.error(err, `Button handler error: ${interaction.customId}`);
  }
}

async function handleSelect(interaction: StringSelectMenuInteraction, client: HoshnayClient): Promise<void> {
  const [prefix] = interaction.customId.split(':');
  const handler =
    client.selectHandlers.get(interaction.customId) ?? client.selectHandlers.get(prefix + ':');
  if (!handler) return;
  try {
    await handler(interaction);
  } catch (err) {
    log.error(err, `Select handler error: ${interaction.customId}`);
  }
}

async function handleModal(interaction: ModalSubmitInteraction, client: HoshnayClient): Promise<void> {
  const [prefix] = interaction.customId.split(':');
  const handler =
    client.modalHandlers.get(interaction.customId) ?? client.modalHandlers.get(prefix + ':');
  if (!handler) return;
  try {
    await handler(interaction);
  } catch (err) {
    log.error(err, `Modal handler error: ${interaction.customId}`);
  }
}
