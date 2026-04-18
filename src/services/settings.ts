import { GuildSettings, FeatureFlag } from '@prisma/client';
import { prisma } from '../database/client';
import { DEFAULTS } from '../config/defaults';
import { BrandSettings } from '../types';
import { createLogger } from '../logging';
import { env } from '../config';

const log = createLogger('settings');

type GuildSettingsWithFlags = GuildSettings & { featureFlags: FeatureFlag[] };

let cachedSettings: GuildSettingsWithFlags | null = null;
let cacheExpiry = 0;
const CACHE_TTL_MS = 30_000; // 30s

export async function getGuildSettings(): Promise<GuildSettingsWithFlags> {
  const now = Date.now();
  if (cachedSettings && now < cacheExpiry) return cachedSettings;

  let settings = await prisma.guildSettings.findUnique({
    where: { guildId: env.GUILD_ID },
    include: { featureFlags: true },
  });

  if (!settings) {
    log.info('No guild settings found — creating defaults...');
    settings = await prisma.guildSettings.create({
      data: {
        guildId: env.GUILD_ID,
        hostName: DEFAULTS.HOST_NAME,
        primaryColor: DEFAULTS.PRIMARY_COLOR,
        secondaryColor: DEFAULTS.SECONDARY_COLOR,
        accentColor: DEFAULTS.ACCENT_COLOR,
        announcementColor: DEFAULTS.ANNOUNCEMENT_COLOR,
        embedColor: DEFAULTS.EMBED_COLOR,
        footerText: DEFAULTS.FOOTER_TEXT,
        authorName: DEFAULTS.AUTHOR_NAME,
        serverPreset: DEFAULTS.SERVER_PRESET,
        ownerId: env.OWNER_ID,
      },
      include: { featureFlags: true },
    });
  }

  cachedSettings = settings;
  cacheExpiry = now + CACHE_TTL_MS;
  return settings;
}

export function invalidateSettingsCache(): void {
  cachedSettings = null;
  cacheExpiry = 0;
}

export async function getBrandSettings(): Promise<BrandSettings> {
  const s = await getGuildSettings();
  return {
    hostName: s.hostName,
    primaryColor: s.primaryColor,
    secondaryColor: s.secondaryColor,
    accentColor: s.accentColor,
    embedColor: s.embedColor,
    announcementColor: s.announcementColor,
    footerText: s.footerText,
    authorName: s.authorName,
    authorIconUrl: s.authorIconUrl,
    thumbnailUrl: s.thumbnailUrl,
    signatureEnabled: s.signatureEnabled,
    signatureText: s.signatureText,
  };
}

export async function isModuleEnabled(module: string): Promise<boolean> {
  const settings = await getGuildSettings();
  const flag = settings.featureFlags.find((f) => f.module === module);
  return flag ? flag.enabled : true; // enabled by default
}

export async function setModuleEnabled(module: string, enabled: boolean): Promise<void> {
  await prisma.featureFlag.upsert({
    where: { guildId_module: { guildId: env.GUILD_ID, module } },
    create: { guildId: env.GUILD_ID, module, enabled },
    update: { enabled },
  });
  invalidateSettingsCache();
}

export async function getLogChannel(type: string): Promise<string | null> {
  const channel = await prisma.logChannel.findUnique({
    where: { guildId_type: { guildId: env.GUILD_ID, type: type as any } },
  });
  return channel?.channelId ?? null;
}
