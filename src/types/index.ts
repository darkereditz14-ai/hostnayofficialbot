import {
  ChatInputCommandInteraction,
  SlashCommandBuilder,
  SlashCommandSubcommandsOnlyBuilder,
  ContextMenuCommandBuilder,
  Message,
  PermissionResolvable,
  AutocompleteInteraction,
  ButtonInteraction,
  StringSelectMenuInteraction,
  ModalSubmitInteraction,
} from 'discord.js';
import { HoshnayClient } from '../core/client';

// ─── Slash Commands ────────────────────────────────────────────────────────────

export interface SlashCommand {
  data: SlashCommandBuilder | SlashCommandSubcommandsOnlyBuilder | ContextMenuCommandBuilder | Omit<SlashCommandBuilder, 'addSubcommandGroup' | 'addSubcommand'>;
  module?: string;
  requiredPermissions?: PermissionResolvable[];
  requiredRoles?: string[]; // role IDs or role types
  staffOnly?: boolean;
  adminOnly?: boolean;
  ownerOnly?: boolean;
  guildOnly?: boolean;
  cooldown?: number; // seconds
  execute(interaction: ChatInputCommandInteraction, client: HoshnayClient): Promise<void>;
  autocomplete?(interaction: AutocompleteInteraction, client: HoshnayClient): Promise<void>;
}

// ─── Prefix Commands ───────────────────────────────────────────────────────────

export interface PrefixCommand {
  name: string;
  aliases: string[];
  description: string;
  module?: string;
  staffOnly?: boolean;
  adminOnly?: boolean;
  ownerOnly?: boolean;
  cooldown?: number;
  execute(message: Message, args: string[], client: HoshnayClient): Promise<void>;
}

// ─── Button / Select / Modal Handlers ─────────────────────────────────────────

export interface ButtonHandler {
  customId: string; // exact match or prefix (ends with ':')
  execute(interaction: ButtonInteraction, client: HoshnayClient): Promise<void>;
}

export interface SelectHandler {
  customId: string;
  execute(interaction: StringSelectMenuInteraction, client: HoshnayClient): Promise<void>;
}

export interface ModalHandler {
  customId: string;
  execute(interaction: ModalSubmitInteraction, client: HoshnayClient): Promise<void>;
}

// ─── Events ───────────────────────────────────────────────────────────────────

export interface BotEvent {
  name: string;
  once?: boolean;
  execute(...args: unknown[]): Promise<void>;
}

// ─── Branding ─────────────────────────────────────────────────────────────────

export interface BrandSettings {
  hostName: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  embedColor: string;
  announcementColor: string;
  footerText: string;
  authorName: string;
  authorIconUrl?: string | null;
  thumbnailUrl?: string | null;
  signatureEnabled: boolean;
  signatureText: string;
}

// ─── Provider abstractions ─────────────────────────────────────────────────────

export interface IHostingProvider {
  name: string;
  createService(params: CreateServiceParams): Promise<ProviderServiceResult>;
  startService(serverId: string): Promise<void>;
  stopService(serverId: string): Promise<void>;
  restartService(serverId: string): Promise<void>;
  suspendService(serverId: string): Promise<void>;
  unsuspendService(serverId: string): Promise<void>;
  terminateService(serverId: string): Promise<void>;
  getServiceStatus(serverId: string): Promise<ServiceStatus>;
  getServiceUsage(serverId: string): Promise<ServiceUsage>;
  createBackup?(serverId: string): Promise<void>;
  getNodeStatus?(): Promise<NodeStatus[]>;
}

export interface CreateServiceParams {
  userId: string;
  planName: string;
  cpu?: number;
  ram?: number;
  disk?: number;
  location?: string;
  extra?: Record<string, unknown>;
}

export interface ProviderServiceResult {
  providerId: string;
  node?: string;
  ipAddress?: string;
  hostname?: string;
}

export interface ServiceStatus {
  state: 'running' | 'stopped' | 'suspended' | 'offline' | 'unknown';
  uptimeSeconds?: number;
}

export interface ServiceUsage {
  cpuPercent?: number;
  ramMb?: number;
  diskMb?: number;
  networkInMb?: number;
  networkOutMb?: number;
}

export interface NodeStatus {
  name: string;
  online: boolean;
  cpuPercent?: number;
  ramPercent?: number;
}

// ─── Payment abstractions ──────────────────────────────────────────────────────

export interface IPaymentProvider {
  name: string;
  method: string;
  generateInstructions(amount: number, currency: string, invoiceId: string): string;
  verifyPayment?(transactionId: string): Promise<boolean>;
}

// ─── Misc utility types ────────────────────────────────────────────────────────

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  perPage: number;
  totalPages: number;
}

export interface CommandContext {
  guildId: string;
  userId: string;
  channelId: string;
}
