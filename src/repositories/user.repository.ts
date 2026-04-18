import { prisma } from '../database/client';
import { env } from '../config';
import { createLogger } from '../logging';

const log = createLogger('user-repo');

export async function findOrCreateUser(discordId: string, username: string, avatarUrl?: string | null) {
  return prisma.user.upsert({
    where: { discordId },
    create: {
      discordId,
      username,
      avatarUrl,
      profile: { create: {} },
    },
    update: {
      username,
      avatarUrl,
    },
    include: { profile: true },
  });
}

export async function getUserByDiscordId(discordId: string) {
  return prisma.user.findUnique({
    where: { discordId },
    include: { profile: true, loyaltyTier: true },
  });
}

export async function getUserWithFullProfile(discordId: string) {
  return prisma.user.findUnique({
    where: { discordId },
    include: {
      profile: true,
      loyaltyTier: true,
      inviteStats: true,
      messageStats: true,
      voiceStats: true,
      levelRecord: true,
      affiliation: true,
    },
  });
}

export async function setBlacklist(discordId: string, blacklisted: boolean, reason?: string) {
  return prisma.user.updateMany({
    where: { discordId },
    data: {
      isBlacklisted: blacklisted,
      blacklistReason: blacklisted ? reason : null,
    },
  });
}

export async function setRiskFlag(discordId: string, flagged: boolean, reason?: string) {
  return prisma.user.updateMany({
    where: { discordId },
    data: {
      isRiskFlagged: flagged,
      riskReason: flagged ? reason : null,
    },
  });
}

export async function addWalletCredit(userId: string, amount: number, description: string, type: string = 'CREDIT', grantedBy?: string) {
  return prisma.$transaction(async (tx) => {
    const profile = await tx.profile.findUnique({ where: { userId }, select: { walletBalance: true } });
    if (!profile) throw new Error('Profile not found');

    const newBalance = Number(profile.walletBalance) + amount;

    await tx.profile.update({
      where: { userId },
      data: { walletBalance: newBalance },
    });

    return tx.walletTransaction.create({
      data: {
        userId,
        type: type as any,
        amount,
        balance: newBalance,
        description,
        grantedBy,
      },
    });
  });
}

export async function deductWalletCredit(userId: string, amount: number, description: string) {
  return prisma.$transaction(async (tx) => {
    const profile = await tx.profile.findUnique({ where: { userId }, select: { walletBalance: true } });
    if (!profile) throw new Error('Profile not found');

    const currentBalance = Number(profile.walletBalance);
    if (currentBalance < amount) throw new Error('Insufficient wallet balance');

    const newBalance = currentBalance - amount;

    await tx.profile.update({
      where: { userId },
      data: { walletBalance: newBalance },
    });

    return tx.walletTransaction.create({
      data: {
        userId,
        type: 'DEBIT',
        amount: -amount,
        balance: newBalance,
        description,
      },
    });
  });
}
