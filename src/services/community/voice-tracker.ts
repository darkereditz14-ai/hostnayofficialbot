import { VoiceState } from 'discord.js';
import { prisma } from '../../database/client';
import { isModuleEnabled } from '../settings';
import { DEFAULTS } from '../../config/defaults';
import { env } from '../../config';
import { createLogger } from '../../logging';

const log = createLogger('voice-tracker');
const voiceJoinTimes = new Map<string, number>(); // discordId -> join timestamp (ms)

export async function handleVoiceUpdate(oldState: VoiceState, newState: VoiceState): Promise<void> {
  if (!(await isModuleEnabled('voice_tracking'))) return;

  const userId = newState.member?.id ?? oldState.member?.id;
  if (!userId || newState.member?.user.bot) return;

  // Member joined a voice channel
  if (!oldState.channelId && newState.channelId) {
    voiceJoinTimes.set(userId, Date.now());
    return;
  }

  // Member left a voice channel
  if (oldState.channelId && !newState.channelId) {
    const joinTime = voiceJoinTimes.get(userId);
    if (!joinTime) return;

    voiceJoinTimes.delete(userId);
    const elapsedSeconds = Math.floor((Date.now() - joinTime) / 1000);

    if (elapsedSeconds < 60) return; // Minimum 1 minute

    const isValid = isValidVoiceSession(oldState, elapsedSeconds);
    if (!isValid) return;

    const user = await prisma.user.findUnique({ where: { discordId: userId } });
    if (!user) return;

    await prisma.voiceStats.upsert({
      where: { userId: user.id },
      create: {
        userId: user.id,
        guildId: env.GUILD_ID,
        totalSeconds: elapsedSeconds,
        validSeconds: elapsedSeconds,
        lastLeaveAt: new Date(),
      },
      update: {
        totalSeconds: { increment: elapsedSeconds },
        validSeconds: { increment: elapsedSeconds },
        lastLeaveAt: new Date(),
      },
    });

    // XP for valid voice time
    const xpGained = Math.floor(elapsedSeconds / 60) * DEFAULTS.XP_PER_VOICE_MINUTE;
    if (xpGained > 0) {
      await prisma.levelRecord.upsert({
        where: { userId: user.id },
        create: { userId: user.id, guildId: env.GUILD_ID, xp: xpGained, level: 0 },
        update: { xp: { increment: xpGained } },
      });
    }
    return;
  }
}

function isValidVoiceSession(state: VoiceState, elapsedSeconds: number): boolean {
  // Anti-AFK: reject if deafened for the entire session
  if (state.selfDeaf || state.serverDeaf) return false;
  // Reject solo sessions in non-public channels (optional threshold)
  const channel = state.channel;
  if (channel && channel.members.size <= 1) return false;
  return true;
}
