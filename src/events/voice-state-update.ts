import { Events, VoiceState } from 'discord.js';
import { handleVoiceUpdate } from '../services/community/voice-tracker';

export default {
  name: Events.VoiceStateUpdate,
  async execute(oldState: VoiceState, newState: VoiceState) {
    if (newState.guild.id !== process.env.GUILD_ID) return;
    await handleVoiceUpdate(oldState, newState).catch(() => {});
  },
};
