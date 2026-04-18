import { GuildMember, PermissionsBitField } from 'discord.js';
import { prisma } from '../database/client';
import { env } from '../config';

// ─── Role Type Checks ──────────────────────────────────────────────────────────

export async function getRoleId(type: RoleType): Promise<string | null> {
  const template = await prisma.roleTemplate.findFirst({
    where: { guildId: env.GUILD_ID, type },
  });
  return template?.roleId ?? null;
}

export type RoleType =
  | 'owner'
  | 'admin'
  | 'mod'
  | 'staff'
  | 'support'
  | 'verified'
  | 'verified_buyer'
  | 'customer'
  | 'booster'
  | 'affiliate'
  | 'reseller'
  | 'member'
  | 'bots'
  | 'muted'
  | 'giveaway_ping'
  | 'announcement_ping'
  | 'unverified';

export const ROLE_HIERARCHY: RoleType[] = [
  'owner',
  'admin',
  'mod',
  'staff',
  'support',
  'reseller',
  'affiliate',
  'verified_buyer',
  'customer',
  'booster',
  'verified',
  'member',
  'unverified',
];

// ─── Permission Checks ─────────────────────────────────────────────────────────

export function isOwner(userId: string): boolean {
  return userId === env.OWNER_ID;
}

export function hasDiscordPermission(member: GuildMember, permission: bigint): boolean {
  return member.permissions.has(permission);
}

export function isAdmin(member: GuildMember): boolean {
  return (
    member.id === env.OWNER_ID ||
    member.permissions.has(PermissionsBitField.Flags.Administrator)
  );
}

export async function hasBotRole(member: GuildMember, type: RoleType): Promise<boolean> {
  const roleId = await getRoleId(type);
  if (!roleId) return false;
  return member.roles.cache.has(roleId);
}

export async function isStaff(member: GuildMember): Promise<boolean> {
  if (isAdmin(member)) return true;
  const staffRoleId = await getRoleId('staff');
  const supportRoleId = await getRoleId('support');
  const modRoleId = await getRoleId('mod');
  return [staffRoleId, supportRoleId, modRoleId].some(
    (id) => id && member.roles.cache.has(id),
  );
}

export async function isMod(member: GuildMember): Promise<boolean> {
  if (isAdmin(member)) return true;
  const modRoleId = await getRoleId('mod');
  return modRoleId ? member.roles.cache.has(modRoleId) : false;
}

// ─── Role Hierarchy Check ──────────────────────────────────────────────────────

export function isHigherInHierarchy(a: GuildMember, b: GuildMember): boolean {
  return a.roles.highest.position > b.roles.highest.position;
}

// ─── Blacklist Check ───────────────────────────────────────────────────────────

export async function isBlacklisted(userId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({
    where: { discordId: userId },
    select: { isBlacklisted: true },
  });
  return user?.isBlacklisted ?? false;
}
