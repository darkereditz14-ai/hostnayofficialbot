import {
  Client,
  Collection,
  GatewayIntentBits,
  Partials,
  REST,
  Routes,
} from 'discord.js';
import { SlashCommand, PrefixCommand } from '../types';
import { env } from '../config';
import { createLogger } from '../logging';

const log = createLogger('client');

export class HoshnayClient extends Client {
  public slashCommands: Collection<string, SlashCommand> = new Collection();
  public prefixCommands: Collection<string, PrefixCommand> = new Collection();
  public aliases: Collection<string, string> = new Collection(); // alias → command name
  public cooldowns: Collection<string, Collection<string, number>> = new Collection();
  public buttonHandlers: Collection<string, (interaction: any) => Promise<void>> = new Collection();
  public selectHandlers: Collection<string, (interaction: any) => Promise<void>> = new Collection();
  public modalHandlers: Collection<string, (interaction: any) => Promise<void>> = new Collection();

  constructor() {
    super({
      intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.GuildMessageReactions,
        GatewayIntentBits.GuildVoiceStates,
        GatewayIntentBits.GuildPresences,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildInvites,
        GatewayIntentBits.GuildModeration,
      ],
      partials: [Partials.Message, Partials.Channel, Partials.Reaction, Partials.GuildMember],
    });
  }

  public async deployCommands(): Promise<void> {
    const rest = new REST({ version: '10' }).setToken(env.DISCORD_TOKEN);
    const commands = this.slashCommands.map((cmd) => cmd.data.toJSON());

    log.info(`Deploying ${commands.length} slash commands to guild ${env.GUILD_ID}...`);

    await rest.put(Routes.applicationGuildCommands(env.DISCORD_CLIENT_ID, env.GUILD_ID), {
      body: commands,
    });

    log.info('Slash commands deployed successfully.');
  }
}
