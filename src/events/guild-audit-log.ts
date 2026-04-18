import { Events, GuildAuditLogsEntry, AuditLogEvent, Guild } from 'discord.js';
import { checkAntiNuke } from '../services/anti-nuke/anti-nuke';

export default {
  name: Events.GuildAuditLogEntryCreate,
  async execute(entry: GuildAuditLogsEntry, guild: Guild) {
    if (guild.id !== process.env.GUILD_ID) return;

    const nukeEvents = [
      AuditLogEvent.ChannelDelete,
      AuditLogEvent.ChannelCreate,
      AuditLogEvent.RoleDelete,
      AuditLogEvent.RoleCreate,
      AuditLogEvent.ChannelOverwriteCreate,
      AuditLogEvent.ChannelOverwriteUpdate,
      AuditLogEvent.ChannelOverwriteDelete,
      AuditLogEvent.MemberBanAdd,
      AuditLogEvent.MemberKick,
      AuditLogEvent.WebhookCreate,
    ];

    if (nukeEvents.includes(entry.action as any)) {
      await checkAntiNuke(entry, guild).catch(() => {});
    }
  },
};
