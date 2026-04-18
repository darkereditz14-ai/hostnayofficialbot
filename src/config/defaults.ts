// Launch defaults — stored in DB but start from here
export const DEFAULTS = {
  HOST_NAME: 'Hostnay',
  PRIMARY_COLOR: '#1a237e',
  SECONDARY_COLOR: '#283593',
  ACCENT_COLOR: '#42a5f5',
  ANNOUNCEMENT_COLOR: '#0d47a1',
  EMBED_COLOR: '#1565c0',
  FOOTER_TEXT: 'Hostnay Hosting',
  AUTHOR_NAME: 'Hostnay',
  SERVER_PRESET: 'Hyper',

  // Pagination
  ITEMS_PER_PAGE: 10,
  LEADERBOARD_PAGE_SIZE: 10,

  // Cooldowns (seconds)
  DAILY_CLAIM_COOLDOWN: 86400,
  TICKET_COOLDOWN: 300,
  MESSAGE_REWARD_COOLDOWN: 60,
  INVITE_MIN_STAY_DAYS: 7,
  ACCOUNT_AGE_MIN_DAYS: 7,

  // XP per activity
  XP_PER_MESSAGE: 15,
  XP_PER_VOICE_MINUTE: 10,
  DAILY_COINS_BASE: 100,

  // Anti-abuse
  MSG_MIN_LENGTH: 5,
  SPAM_THRESHOLD: 5,
  SPAM_WINDOW_SECS: 5,
  FLOOD_THRESHOLD: 10,
  CAPS_THRESHOLD_PCT: 70,
  EMOJI_SPAM_THRESHOLD: 10,
  MENTION_SPAM_THRESHOLD: 5,

  // Anti-nuke thresholds
  NUKE_CHANNEL_DELETE_THRESHOLD: 3,
  NUKE_ROLE_DELETE_THRESHOLD: 3,
  NUKE_TIME_WINDOW_SECS: 10,

  // Raid
  RAID_JOIN_THRESHOLD: 10,
  RAID_JOIN_WINDOW_SECS: 10,

  // Ticket SLA (hours)
  TICKET_SLA_HOURS: 24,
  TICKET_INACTIVITY_HOURS: 48,

  // Renewal grace period (days)
  SERVICE_GRACE_PERIOD_DAYS: 3,
  SERVICE_REMINDER_DAYS: [7, 3, 1],
} as const;

export const EMOJI = {
  // Status
  SUCCESS: '✅',
  FAILED: '❌',
  WARNING: '⚠️',
  PENDING: '⏳',
  INFO: 'ℹ️',
  ONLINE: '🟢',
  OFFLINE: '🔴',
  IDLE: '🟡',

  // Hosting
  HOST: '🖥️',
  SERVER: '⚙️',
  NODE: '🔗',
  RAM: '💾',
  CPU: '🖥️',
  DISK: '💿',
  BACKUP: '📦',
  RENEW: '🔁',
  DEPLOY: '🚀',
  SUSPEND: '🔒',
  UNSUSPEND: '🔓',
  TERMINATE: '💀',
  VPS: '🖧',
  GAMEHOST: '🎮',

  // Payment
  PAYMENT: '💳',
  INVOICE: '🧾',
  PAID: '💰',
  UNPAID: '💸',
  WALLET: '👜',
  BKASH: '📱',
  NAGAD: '📲',
  PAYPAL: '🅿️',
  CRYPTO: '₿',
  ROCKET: '🚀',

  // Community
  TICKET: '🎫',
  STAFF: '👮',
  RULES: '📜',
  FAQ: '❓',
  REVIEW: '⭐',
  VOUCH: '✨',
  PARTNER: '🤝',
  GIVEAWAY: '🎉',
  FUN: '🎭',
  GAME: '🕹️',
  COIN: '🪙',
  DAILY: '📅',
  XP: '⚡',
  LEVEL: '📈',

  // Navigation
  ARROW: '➤',
  BACK: '◀',
  NEXT: '▶',
  HOME: '🏠',
  MENU: '📋',
  PANEL: '🗂️',
  DOT: '•',
} as const;

export const COLORS = {
  PRIMARY: 0x1a237e,
  SUCCESS: 0x2e7d32,
  ERROR: 0xb71c1c,
  WARNING: 0xe65100,
  INFO: 0x0277bd,
  NEUTRAL: 0x424242,
  ANNOUNCEMENT: 0x0d47a1,
} as const;
