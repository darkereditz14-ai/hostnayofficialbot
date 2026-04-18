import { PrismaClient } from '@prisma/client';
import { env } from '../src/config/env';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding guild defaults...');

  await prisma.guildSettings.upsert({
    where: { guildId: env.GUILD_ID },
    create: {
      guildId: env.GUILD_ID,
      hostName: 'Hostnay',
      primaryColor: '#1a237e',
      secondaryColor: '#283593',
      accentColor: '#42a5f5',
      embedColor: '#1565c0',
      announcementColor: '#0d47a1',
      footerText: 'Hostnay Hosting',
      authorName: 'Hostnay',
      serverPreset: 'Hyper',
      ownerId: env.OWNER_ID,
    },
    update: {},
  });

  // Seed default ticket categories
  const categories = [
    { name: 'Billing', emoji: '💳', description: 'Payment, invoice, and refund issues', priority: 'NORMAL' as const },
    { name: 'Technical Support', emoji: '🔧', description: 'Server technical issues', priority: 'HIGH' as const },
    { name: 'Sales', emoji: '🛒', description: 'New orders and plan inquiries', priority: 'NORMAL' as const },
    { name: 'Renewal', emoji: '🔁', description: 'Service renewal requests', priority: 'NORMAL' as const },
    { name: 'Affiliate Help', emoji: '🤝', description: 'Affiliate and referral questions', priority: 'LOW' as const },
    { name: 'Migration Request', emoji: '📦', description: 'Migrate from another host', priority: 'NORMAL' as const },
    { name: 'Custom Quote', emoji: '💡', description: 'Request a custom hosting plan', priority: 'NORMAL' as const },
    { name: 'Abuse Report', emoji: '🚨', description: 'Report abuse or violations', priority: 'HIGH' as const },
    { name: 'General Support', emoji: '❓', description: 'General questions', priority: 'LOW' as const },
  ];

  for (const [i, cat] of categories.entries()) {
    await prisma.ticketCategory.upsert({
      where: { id: `seed-cat-${i}` },
      create: {
        id: `seed-cat-${i}`,
        guildId: env.GUILD_ID,
        ...cat,
        sortOrder: i,
      },
      update: {},
    });
  }

  // Seed role templates
  const roles = [
    { type: 'owner', name: 'Owner' },
    { type: 'admin', name: 'Admin' },
    { type: 'mod', name: 'Mod' },
    { type: 'staff', name: 'Staff' },
    { type: 'support', name: 'Support' },
    { type: 'verified', name: 'Verified' },
    { type: 'verified_buyer', name: 'Verified Buyer' },
    { type: 'customer', name: 'Customer' },
    { type: 'booster', name: 'Booster' },
    { type: 'affiliate', name: 'Affiliate' },
    { type: 'reseller', name: 'Reseller' },
    { type: 'member', name: 'Member' },
    { type: 'bots', name: 'Bots' },
    { type: 'muted', name: 'Muted' },
    { type: 'giveaway_ping', name: 'Giveaway Ping' },
    { type: 'announcement_ping', name: 'Announcement Ping' },
    { type: 'unverified', name: 'Unverified' },
  ];

  for (const role of roles) {
    await prisma.roleTemplate.upsert({
      where: { id: `seed-role-${role.type}` },
      create: {
        id: `seed-role-${role.type}`,
        guildId: env.GUILD_ID,
        name: role.name,
        type: role.type,
        preset: 'Hyper',
      },
      update: {},
    });
  }

  console.log('Seed complete!');
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
