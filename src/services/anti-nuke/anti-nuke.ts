import { GuildAuditLogsEntry, Guild, AuditLogEvent, GuildMember } from 'discord.js';
import { prisma } from '../../database/client';
import { env } from '../../config';
import { createLogger } from '../../logging';
import { getGuildSettings } from '../settings';

const log = createLogger('anti-nuke');

// Track recent destructive actions per user: userId -> { action -> timestamps[] }
const actionTracker = new Map<string, Map<string, number[]>>();

export async function checkAntiNuke(entry: GuildAuditLogsEntry, guild: Guild): Promise<void> {
  const config = await prisma.antiNukeConfig.findUnique({
    where: { guildId: env.GUILD_ID },
  });
  if (!config?.enabled) return;

  const executorId = entry.executorId;
  if (!executorId) return;

  // Exempt users/roles
  if (config.exemptUsers.includes(executorId)) return;
  if (executorId === env.OWNER_ID) return;

  const executor = await guild.members.fetch(executorId).catch(() => null);
  if (!executor) return;

  // Check if executor has an exempt role
  if (config.exemptRoles.some((roleId) => executor.roles.cache.has(roleId))) return;

  const actionKey = getActionKey(entry.action as AuditLogEvent);
  if (!actionKey) return;

  const threshold = getThreshold(config, actionKey);
  const windowMs = config.timeWindowSeconds * 1000;

  // Track this action
  if (!actionTracker.has(executorId)) actionTracker.set(executorId, new Map());
  const userActions = actionTracker.get(executorId)!;
  if (!userActions.has(actionKey)) userActions.set(actionKey, []);

  const now = Date.now();
  const timestamps = userActions.get(actionKey)!.filter((t) => now - t < windowMs);
  timestamps.push(now);
  userActions.set(actionKey, timestamps);

  if (timestamps.length >= threshold) {
    log.warn(`Anti-nuke triggered: ${executorId} performed ${actionKey} x${timestamps.length}`);
    await triggerAntiNukeResponse(executor, guild, actionKey, timestamps.length, config);
    userActions.clear(); // Reset after triggering
  }
}

async function triggerAntiNukeResponse(
  executor: GuildMember,
  guild: Guild,
  actionType: string,
  count: number,
  config: any,
): Promise<void> {
  // Record incident
  await prisma.antiNukeIncident.create({
    data: {
      guildId: guild.id,
      offenderId: executor.id,
      actionType,
      actionCount: count,
      window: config.timeWindowSeconds,
    },
  });

  // Alert channel
  if (config.alertChannelId) {
    const alertChannel = guild.channels.cache.get(config.alertChannelId) as any;
    if (alertChannel?.isTextBased()) {
      await alertChannel.send({
        content: `🚨 **Anti-Nuke Alert!**\n<@${executor.id}> performed \`${actionType}\` x**${count}** times in ${config.timeWindowSeconds}s.\n<@${env.OWNER_ID}>`,
      }).catch(() => {});
    }
  }

  // Remove dangerous permissions
  if (config.autoRemovePermissions) {
    await executor.roles.set([]).catch(() => {});
    log.info(`Removed all roles from ${executor.id} due to anti-nuke`);
  }

  // Trigger emergency mode
  if (config.triggerEmergencyMode) {
    await prisma.guildSettings.update({
      where: { guildId: env.GUILD_ID },
      data: { emergencyMode: true },
    });
    log.warn('Emergency mode activated by anti-nuke');
  }
}

function getActionKey(action: AuditLogEvent): string | null {
  const map: Partial<Record<AuditLogEvent, string>> = {
    [AuditLogEvent.ChannelDelete]: 'channelDelete',
    [AuditLogEvent.ChannelCreate]: 'channelCreate',
    [AuditLogEvent.RoleDelete]: 'roleDelete',
    [AuditLogEvent.RoleCreate]: 'roleCreate',
    [AuditLogEvent.ChannelOverwriteCreate]: 'permOverwrite',
    [AuditLogEvent.ChannelOverwriteUpdate]: 'permOverwrite',
    [AuditLogEvent.ChannelOverwriteDelete]: 'permOverwrite',
    [AuditLogEvent.MemberBanAdd]: 'massBan',
    [AuditLogEvent.MemberKick]: 'massKick',
    [AuditLogEvent.WebhookCreate]: 'webhookCreate',
  };
  return map[action] ?? null;
}

function getThreshold(config: any, actionKey: string): number {
  const map: Record<string, number> = {
    channelDelete: config.channelDeleteThreshold,
    channelCreate: config.channelCreateThreshold,
    roleDelete: config.roleDeleteThreshold,
    roleCreate: config.roleCreateThreshold,
    permOverwrite: config.permOverwriteThreshold,
    massBan: config.kickBanThreshold,
    massKick: config.kickBanThreshold,
    webhookCreate: config.webhookCreateThreshold,
  };
  return map[actionKey] ?? 5;
}
