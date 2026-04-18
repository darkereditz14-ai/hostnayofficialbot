import { Message } from 'discord.js';
import stringSimilarity from 'string-similarity';
import { HoshnayClient } from './client';
import { getBrandSettings, isModuleEnabled, getGuildSettings } from '../services/settings';
import { isOwner, isAdmin, isStaff } from '../permissions';
import { correctionEmbed, errorEmbed } from '../utils/builders';
import { isBlacklisted } from '../repositories/user.repository';
import { createLogger } from '../logging';
import { env } from '../config';

const log = createLogger('prefix-handler');

export async function handlePrefixMessage(message: Message, client: HoshnayClient): Promise<void> {
  if (message.author.bot) return;
  if (!message.guild || message.guild.id !== env.GUILD_ID) return;

  const settings = await getGuildSettings();
  const prefix = settings.commandPrefix;

  if (!message.content.startsWith(prefix)) return;

  const args = message.content.slice(prefix.length).trim().split(/\s+/);
  const rawCommand = args.shift()?.toLowerCase();
  if (!rawCommand) return;

  if (await isBlacklisted(message.author.id)) return;

  // Resolve command name from alias map
  const commandName = client.aliases.get(rawCommand) ?? rawCommand;
  const command = client.prefixCommands.get(commandName);

  if (!command) {
    // Typo suggestion
    if (settings.typoSuggestionsEnabled) {
      const allAliases = [...client.aliases.keys(), ...client.prefixCommands.keys()];
      const match = stringSimilarity.findBestMatch(rawCommand, allAliases);
      if (match.bestMatch.rating > 0.6) {
        const suggestion = `${prefix}${match.bestMatch.target}`;
        try {
          const reply = await message.reply({
            embeds: [correctionEmbed(suggestion)],
          });
          // Auto-delete after 8 seconds
          setTimeout(() => reply.delete().catch(() => {}), 8000);
        } catch {}
      }
    }
    return;
  }

  const member = message.guild.members.cache.get(message.author.id);
  if (!member) return;

  const brand = await getBrandSettings();

  if (command.ownerOnly && !isOwner(message.author.id)) {
    await message.reply({ embeds: [errorEmbed(brand, 'This command is restricted to the bot owner.')] });
    return;
  }

  if (command.adminOnly && !isAdmin(member)) {
    await message.reply({ embeds: [errorEmbed(brand, 'You need Administrator permissions to use this command.')] });
    return;
  }

  if (command.staffOnly && !(await isStaff(member))) {
    await message.reply({ embeds: [errorEmbed(brand, 'This command is restricted to staff members.')] });
    return;
  }

  try {
    await command.execute(message, args, client);
  } catch (err) {
    log.error(err, `Error executing prefix command: ${commandName}`);
    await message.reply({ embeds: [errorEmbed(brand, 'An unexpected error occurred.')] });
  }
}
