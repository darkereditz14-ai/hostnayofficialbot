import {
  EmbedBuilder,
  ButtonBuilder,
  ButtonStyle,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
} from 'discord.js';
import { BrandSettings } from '../types';
import { COLORS, EMOJI } from '../config/defaults';

// ─── Embed Builders ────────────────────────────────────────────────────────────

export function buildEmbed(brand: BrandSettings, options?: {
  title?: string;
  description?: string;
  color?: number;
  fields?: { name: string; value: string; inline?: boolean }[];
  thumbnail?: string | null;
  image?: string;
  footer?: string;
  timestamp?: boolean;
  author?: { name: string; iconURL?: string };
}): EmbedBuilder {
  const embed = new EmbedBuilder()
    .setColor((options?.color ?? parseInt(brand.embedColor.replace('#', ''), 16)) as any);

  if (options?.title) embed.setTitle(options.title);
  if (options?.description) embed.setDescription(options.description);
  if (options?.thumbnail !== undefined) embed.setThumbnail(options.thumbnail);
  if (options?.image) embed.setImage(options.image);
  if (options?.fields?.length) embed.addFields(options.fields);
  if (options?.timestamp) embed.setTimestamp();

  const footerText = options?.footer ?? brand.footerText;
  embed.setFooter({
    text: footerText,
    iconURL: brand.authorIconUrl ?? undefined,
  });

  if (options?.author) {
    embed.setAuthor({
      name: options.author.name,
      iconURL: options.author.iconURL ?? brand.authorIconUrl ?? undefined,
    });
  }

  return embed;
}

export function successEmbed(brand: BrandSettings, description: string, title?: string): EmbedBuilder {
  return buildEmbed(brand, {
    title: title ?? `${EMOJI.SUCCESS} Success`,
    description,
    color: COLORS.SUCCESS,
    timestamp: true,
  });
}

export function errorEmbed(brand: BrandSettings, description: string, title?: string): EmbedBuilder {
  return buildEmbed(brand, {
    title: title ?? `${EMOJI.FAILED} Error`,
    description,
    color: COLORS.ERROR,
    timestamp: true,
  });
}

export function warnEmbed(brand: BrandSettings, description: string, title?: string): EmbedBuilder {
  return buildEmbed(brand, {
    title: title ?? `${EMOJI.WARNING} Warning`,
    description,
    color: COLORS.WARNING,
    timestamp: true,
  });
}

export function infoEmbed(brand: BrandSettings, description: string, title?: string): EmbedBuilder {
  return buildEmbed(brand, {
    title: title ?? `${EMOJI.INFO} Information`,
    description,
    color: COLORS.INFO,
    timestamp: true,
  });
}

// ─── Typo Correction Embed ─────────────────────────────────────────────────────

export function correctionEmbed(suggestedCommand: string): EmbedBuilder {
  return new EmbedBuilder()
    .setColor(COLORS.NEUTRAL as any)
    .setDescription(`${EMOJI.INFO} Did you mean \`${suggestedCommand}\`?`)
    .setFooter({ text: 'This message is only visible to you.' });
}

// ─── Button Builders ───────────────────────────────────────────────────────────

export function primaryButton(customId: string, label: string, emoji?: string): ButtonBuilder {
  const btn = new ButtonBuilder()
    .setCustomId(customId)
    .setLabel(label)
    .setStyle(ButtonStyle.Primary);
  if (emoji) btn.setEmoji(emoji);
  return btn;
}

export function successButton(customId: string, label: string, emoji?: string): ButtonBuilder {
  const btn = new ButtonBuilder()
    .setCustomId(customId)
    .setLabel(label)
    .setStyle(ButtonStyle.Success);
  if (emoji) btn.setEmoji(emoji);
  return btn;
}

export function dangerButton(customId: string, label: string, emoji?: string): ButtonBuilder {
  const btn = new ButtonBuilder()
    .setCustomId(customId)
    .setLabel(label)
    .setStyle(ButtonStyle.Danger);
  if (emoji) btn.setEmoji(emoji);
  return btn;
}

export function secondaryButton(customId: string, label: string, emoji?: string): ButtonBuilder {
  const btn = new ButtonBuilder()
    .setCustomId(customId)
    .setLabel(label)
    .setStyle(ButtonStyle.Secondary);
  if (emoji) btn.setEmoji(emoji);
  return btn;
}

export function linkButton(url: string, label: string, emoji?: string): ButtonBuilder {
  const btn = new ButtonBuilder()
    .setURL(url)
    .setLabel(label)
    .setStyle(ButtonStyle.Link);
  if (emoji) btn.setEmoji(emoji);
  return btn;
}

export function row(...buttons: ButtonBuilder[]): ActionRowBuilder<ButtonBuilder> {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(...buttons);
}

export function selectRow(select: StringSelectMenuBuilder): ActionRowBuilder<StringSelectMenuBuilder> {
  return new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(select);
}

// ─── Paginator ─────────────────────────────────────────────────────────────────

export function paginatorButtons(page: number, totalPages: number, prefix: string): ActionRowBuilder<ButtonBuilder> {
  return row(
    secondaryButton(`${prefix}:prev:${page}`, 'Previous', EMOJI.BACK).setDisabled(page <= 1),
    secondaryButton(`${prefix}:page`, `${page} / ${totalPages}`, '📄').setDisabled(true),
    secondaryButton(`${prefix}:next:${page}`, 'Next', EMOJI.NEXT).setDisabled(page >= totalPages),
  );
}

// ─── Confirmation Dialog ───────────────────────────────────────────────────────

export function confirmationButtons(confirmId: string, cancelId: string): ActionRowBuilder<ButtonBuilder> {
  return row(
    successButton(confirmId, 'Confirm', EMOJI.SUCCESS),
    dangerButton(cancelId, 'Cancel', EMOJI.FAILED),
  );
}
