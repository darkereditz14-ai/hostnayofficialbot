import { readdirSync, statSync } from 'fs';
import { join } from 'path';
import { HoshnayClient } from './client';
import { SlashCommand, PrefixCommand } from '../types';
import { createLogger } from '../logging';

const log = createLogger('command-handler');

export async function loadSlashCommands(client: HoshnayClient, dir: string): Promise<void> {
  if (!statSync(dir, { throwIfNoEntry: false })?.isDirectory()) return;

  const entries = readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      await loadSlashCommands(client, fullPath);
      continue;
    }
    if (!entry.name.endsWith('.ts') && !entry.name.endsWith('.js')) continue;

    try {
      const module = await import(fullPath);
      const command: SlashCommand = module.default ?? module.command;
      if (!command?.data || !command?.execute) continue;

      client.slashCommands.set(command.data.name, command);
      log.debug(`Loaded slash command: /${command.data.name}`);
    } catch (err) {
      log.error(err, `Failed to load slash command: ${fullPath}`);
    }
  }
}

export async function loadPrefixCommands(client: HoshnayClient, dir: string): Promise<void> {
  if (!statSync(dir, { throwIfNoEntry: false })?.isDirectory()) return;

  const entries = readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      await loadPrefixCommands(client, fullPath);
      continue;
    }
    if (!entry.name.endsWith('.ts') && !entry.name.endsWith('.js')) continue;

    try {
      const module = await import(fullPath);
      const command: PrefixCommand = module.prefixCommand ?? module.default?.prefixCommand;
      if (!command?.name) continue;

      client.prefixCommands.set(command.name, command);
      for (const alias of command.aliases ?? []) {
        client.aliases.set(alias, command.name);
      }
      log.debug(`Loaded prefix command: ${command.name} [${command.aliases?.join(', ')}]`);
    } catch (err) {
      log.error(err, `Failed to load prefix command: ${fullPath}`);
    }
  }
}

export async function loadEvents(client: HoshnayClient, dir: string): Promise<void> {
  if (!statSync(dir, { throwIfNoEntry: false })?.isDirectory()) return;

  const entries = readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (!entry.name.endsWith('.ts') && !entry.name.endsWith('.js')) continue;

    try {
      const module = await import(fullPath);
      const event = module.default ?? module.event;
      if (!event?.name || !event?.execute) continue;

      if (event.once) {
        client.once(event.name, (...args) => event.execute(...args));
      } else {
        client.on(event.name, (...args) => event.execute(...args));
      }
      log.debug(`Loaded event: ${event.name}`);
    } catch (err) {
      log.error(err, `Failed to load event: ${fullPath}`);
    }
  }
}
