import { EmbedBuilder, type ColorResolvable } from 'discord.js';
import type { EmojiService } from '../services/emojis.js';
import type { Media, Recommendation } from '../types.js';
import type { TrackedTitle } from '../services/database.js';
import { truncate } from '../utils/text.js';

export const MOCHI_BLUE = '#80DBDF' as ColorResolvable;

export function emoji(emojis: EmojiService, name: string, fallback: string): string {
  return emojis.resolve(name, fallback);
}

export function mediaEmbed(media: Media, emojis: EmojiService, tracked?: TrackedTitle): EmbedBuilder {
  const kindIcon =
    media.kind === 'MANHWA'
      ? emoji(emojis, 'manhwa', '🇰🇷')
      : media.kind === 'MANHUA'
        ? emoji(emojis, 'manhua', '🇨🇳')
        : emoji(emojis, 'manga', '🇯🇵');
  const embed = new EmbedBuilder()
    .setColor(MOCHI_BLUE)
    .setTitle(`${kindIcon} ${media.title}`)
    .setURL(media.url)
    .setDescription(truncate(media.description, 700))
    .setFooter({ text: 'MochiReads · Metadata via AniList / MangaDex' });
  if (media.coverUrl) embed.setThumbnail(media.coverUrl);
  if (media.bannerUrl ?? media.coverUrl) embed.setImage(media.bannerUrl ?? media.coverUrl);
  embed.addFields({
    name: 'Details',
    value: [
      `**Type:** ${media.kind.toLowerCase()}`,
      `**Status:** ${media.status.toLowerCase().replaceAll('_', ' ')}`,
      media.year ? `**Started:** ${media.year}` : '',
      media.genres.length ? `**Genres:** ${media.genres.slice(0, 4).join(' · ')}` : ''
    ]
      .filter(Boolean)
      .join('\n'),
    inline: true
  });
  if (tracked)
    embed.addFields({
      name: `${emoji(emojis, 'read', '📖')} Your progress`,
      value: `**${tracked.status.replaceAll('_', ' ')}**${tracked.currentChapter ? ` · Chapter ${tracked.currentChapter}` : ''}\n${tracked.alerts ? `${emoji(emojis, 'bell', '🔔')} Chapter alerts are on` : `${emoji(emojis, 'quiet', '🔕')} Alerts are muted`}`,
      inline: true
    });
  return embed;
}

export function recommendationEmbed(recommendation: Recommendation, emojis: EmojiService): EmbedBuilder {
  return mediaEmbed(recommendation.media, emojis)
    .setTitle(`${emoji(emojis, 'sparkle', '✨')} A little reading treat\n${recommendation.media.title}`)
    .addFields({ name: 'Why this one?', value: recommendation.reason });
}

export function libraryEmbed(items: TrackedTitle[], user: string, emojis: EmojiService): EmbedBuilder {
  const grouped = new Map<string, TrackedTitle[]>();
  for (const item of items) grouped.set(item.status, [...(grouped.get(item.status) ?? []), item]);
  const lines: string[] = [];
  const labels: Record<string, string> = {
    reading: `${emoji(emojis, 'read', '📖')} Reading`,
    plan_to_read: `${emoji(emojis, 'bookmark', '🔖')} Plan to read`,
    completed: `${emoji(emojis, 'completed', '✅')} Completed`,
    paused: `${emoji(emojis, 'paused', '⏸️')} Paused`,
    dropped: '🗑️ Dropped'
  };
  for (const status of ['reading', 'plan_to_read', 'completed', 'paused', 'dropped']) {
    const group = grouped.get(status);
    if (group?.length)
      lines.push(
        `**${labels[status] ?? status}**\n${group
          .slice(0, 8)
          .map((item) => `• **${item.media.title}**${item.currentChapter ? ` · Ch. ${item.currentChapter}` : ''}`)
          .join('\n')}`
      );
  }
  return new EmbedBuilder()
    .setColor(MOCHI_BLUE)
    .setTitle(`${emoji(emojis, 'mochi', '🍡')} ${user}'s Library`)
    .setDescription(lines.join('\n\n') || 'Your library is still waiting for its first story.\nTry `/read search` or `/read recommend`.')
    .setFooter({ text: 'MochiReads · Your reading corner' });
}

export function chapterEmbed(item: TrackedTitle, chapterNumber: string | null, emojis: EmojiService): EmbedBuilder {
  return new EmbedBuilder()
    .setColor(MOCHI_BLUE)
    .setTitle(`${emoji(emojis, 'bell', '🔔')} New chapter available`)
    .setDescription(
      `**${item.media.title}**\nChapter **${chapterNumber ?? 'new'}** is out.\n\nYou were at ${item.currentChapter ? `chapter ${item.currentChapter}` : 'the beginning'}. Ready to catch up?`
    )
    .setThumbnail(item.media.coverUrl)
    .setURL(item.media.url)
    .setTimestamp()
    .setFooter({ text: 'MochiReads · No rush, just one chapter at a time' });
}
