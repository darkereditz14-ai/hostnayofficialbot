import { Events, GuildMember } from 'discord.js';
import { updateInviteOnLeave } from '../services/community/invite-tracker';

export default {
  name: Events.GuildMemberRemove,
  async execute(member: GuildMember) {
    if (member.guild.id !== process.env.GUILD_ID) return;
    await updateInviteOnLeave(member.id, member.guild.id).catch(() => {});
  },
};
