import type { Client } from 'discord.js';
import type { Logger } from 'pino';
import type { Config } from '../config.js';
import type { AniListClient } from '../sources/anilist.js';
import type { MangaDexClient } from '../sources/mangadex.js';
import type { Database } from './database.js';
import type { EmojiService } from './emojis.js';
import { chapterEmbed } from '../ui/theme.js';
import { recommendationEmbed } from '../ui/theme.js';

export class Scheduler {
  private timer: NodeJS.Timeout | null = null;
  private lastDailyDay = '';
  constructor(
    private readonly deps: {
      config: Config;
      database: Database;
      mangaDex: MangaDexClient;
      aniList: AniListClient;
      emojis: EmojiService;
      logger: Logger;
    }
  ) {}
  start(client: Client<true>): void {
    this.timer = setInterval(() => void this.poll(client), this.deps.config.CHECK_INTERVAL_MINUTES * 60_000);
    void this.poll(client);
  }
  stop(): void {
    if (this.timer) clearInterval(this.timer);
  }
  private async poll(client: Client<true>): Promise<void> {
    const tracked = this.deps.database.allAlerting().filter((item) => item.media.source === 'mangadex' || item.media.releaseSourceId);
    const byMedia = new Map<string, typeof tracked>();
    for (const item of tracked) byMedia.set(item.media.id, [...(byMedia.get(item.media.id) ?? []), item]);
    for (const [mediaId, items] of byMedia) {
      const first = items[0];
      if (!first) continue;
      try {
        const sourceId = first.media.releaseSourceId ?? first.media.sourceId;
        const newest = (await this.deps.mangaDex.chapters(sourceId, this.deps.config.DEFAULT_CHAPTER_LANGUAGE))[0];
        if (!newest) continue;
        if (first.lastChapterId === null) {
          for (const item of items) this.deps.database.setLastChapter(item.userId, item.guildId, mediaId, newest.id);
          this.deps.database.markRelease(mediaId, newest);
          continue;
        }
        if (newest.id === first.lastChapterId) continue;
        this.deps.database.markRelease(mediaId, newest);
        this.deps.logger.info({ media: first.media.title, chapter: newest.number }, 'New chapter recorded');
        for (const item of items) {
          this.deps.database.setLastChapter(item.userId, item.guildId, mediaId, newest.id);
          const reminder = this.deps.database.getReminder(item.userId, item.guildId, 'chapter');
          if (reminder && !reminder.enabled) continue;
          const channel = await client.channels.fetch(reminder?.channelId ?? item.guildId).catch(() => null);
          if (channel?.isTextBased() && 'send' in channel)
            await channel.send({
              content: `<@${item.userId}>`,
              embeds: [chapterEmbed(item, newest.number, this.deps.emojis)],
              allowedMentions: { users: [item.userId] }
            });
        }
      } catch (error) {
        this.deps.logger.warn({ error, media: first.media.title }, 'Could not check a tracked title');
      }
    }
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: this.deps.config.BOT_TIMEZONE }).format(new Date());
    const hour = Number(
      new Intl.DateTimeFormat('en', { hour: '2-digit', hour12: false, timeZone: this.deps.config.BOT_TIMEZONE }).format(new Date())
    );
    if (hour === this.deps.config.DAILY_RECOMMENDATION_HOUR && day !== this.lastDailyDay) {
      this.lastDailyDay = day;
      for (const reminder of this.deps.database.listReminders('daily')) {
        const recommendation = await import('./recommendations.js').then(({ getRecommendation }) =>
          getRecommendation(this.deps.aniList, this.deps.database, reminder.userId, reminder.guildId)
        );
        const channel = await client.channels.fetch(reminder.channelId).catch(() => null);
        if (recommendation && channel?.isTextBased() && 'send' in channel)
          await channel.send({
            content: `<@${reminder.userId}>`,
            embeds: [recommendationEmbed(recommendation, this.deps.emojis)],
            allowedMentions: { users: [reminder.userId] }
          });
      }
    }
  }
}
