import { Events, GuildMember } from 'discord.js';
import { HoshnayClient } from '../core/client';
import { handleMemberJoin } from '../services/community/welcome';
import { trackInvite } from '../services/community/invite-tracker';
import { checkRaid } from '../services/raid/raid-guard';

export default {
  name: Events.GuildMemberAdd,
  async execute(member: GuildMember) {
    if (member.guild.id !== process.env.GUILD_ID) return;

    // Raid detection first
    await checkRaid(member).catch(() => {});

    // Track which invite was used
    await trackInvite(member).catch(() => {});

    // Welcome & autorole
    await handleMemberJoin(member).catch(() => {});
  },
};
