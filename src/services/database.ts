import DatabaseDriver from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Chapter, Media, TrackingStatus } from '../types.js';

export interface TrackedTitle {
  userId: string;
  guildId: string;
  media: Media;
  status: TrackingStatus;
  currentChapter: string | null;
  lastChapterId: string | null;
  favorite: boolean;
  alerts: boolean;
  createdAt: string;
}
export interface Reminder {
  userId: string;
  guildId: string;
  channelId: string;
  kind: 'chapter' | 'daily';
  enabled: boolean;
}

export class Database {
  private readonly db: DatabaseDriver.Database;
  constructor(path: string) {
    mkdirSync(dirname(path), { recursive: true });
    this.db = new DatabaseDriver(path);
    this.db.pragma('journal_mode = WAL');
    this.db.exec(
      `CREATE TABLE IF NOT EXISTS media (id TEXT PRIMARY KEY, payload TEXT NOT NULL, updated_at TEXT NOT NULL); CREATE TABLE IF NOT EXISTS tracking (user_id TEXT NOT NULL, guild_id TEXT NOT NULL, media_id TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'reading', current_chapter TEXT, last_chapter_id TEXT, favorite INTEGER NOT NULL DEFAULT 0, alerts INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, PRIMARY KEY (user_id, guild_id, media_id), FOREIGN KEY(media_id) REFERENCES media(id)); CREATE TABLE IF NOT EXISTS reminders (user_id TEXT NOT NULL, guild_id TEXT NOT NULL, channel_id TEXT NOT NULL, kind TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 1, PRIMARY KEY(user_id, guild_id, kind)); CREATE TABLE IF NOT EXISTS releases (media_id TEXT NOT NULL, chapter_id TEXT NOT NULL, payload TEXT NOT NULL, seen_at TEXT NOT NULL, PRIMARY KEY(media_id, chapter_id));`
    );
  }
  getMedia(id: string): Media | null {
    const row = this.db.prepare('SELECT payload FROM media WHERE id=?').get(id) as { payload: string } | undefined;
    return row ? (JSON.parse(row.payload) as Media) : null;
  }
  saveMedia(media: Media): void {
    this.db
      .prepare(
        'INSERT INTO media(id,payload,updated_at) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload, updated_at=excluded.updated_at'
      )
      .run(media.id, JSON.stringify(media), new Date().toISOString());
  }
  track(userId: string, guildId: string, media: Media): void {
    this.saveMedia(media);
    this.db
      .prepare(
        'INSERT INTO tracking(user_id,guild_id,media_id,created_at) VALUES(?,?,?,?) ON CONFLICT(user_id,guild_id,media_id) DO UPDATE SET alerts=1'
      )
      .run(userId, guildId, media.id, new Date().toISOString());
  }
  untrack(userId: string, guildId: string, mediaId: string): void {
    this.db.prepare('DELETE FROM tracking WHERE user_id=? AND guild_id=? AND media_id=?').run(userId, guildId, mediaId);
  }
  updateProgress(userId: string, guildId: string, mediaId: string, chapter: string): void {
    this.db
      .prepare('UPDATE tracking SET current_chapter=? WHERE user_id=? AND guild_id=? AND media_id=?')
      .run(chapter, userId, guildId, mediaId);
  }
  updateStatus(userId: string, guildId: string, mediaId: string, status: TrackingStatus): void {
    this.db.prepare('UPDATE tracking SET status=? WHERE user_id=? AND guild_id=? AND media_id=?').run(status, userId, guildId, mediaId);
  }
  setAlert(userId: string, guildId: string, mediaId: string, enabled: boolean): void {
    this.db
      .prepare('UPDATE tracking SET alerts=? WHERE user_id=? AND guild_id=? AND media_id=?')
      .run(enabled ? 1 : 0, userId, guildId, mediaId);
  }
  list(userId: string, guildId: string, status?: TrackingStatus): TrackedTitle[] {
    const rows = (
      status
        ? this.db
            .prepare(
              'SELECT t.*,m.payload FROM tracking t JOIN media m ON m.id=t.media_id WHERE t.user_id=? AND t.guild_id=? AND t.status=? ORDER BY t.created_at DESC'
            )
            .all(userId, guildId, status)
        : this.db
            .prepare(
              'SELECT t.*,m.payload FROM tracking t JOIN media m ON m.id=t.media_id WHERE t.user_id=? AND t.guild_id=? ORDER BY t.created_at DESC'
            )
            .all(userId, guildId)
    ) as Array<Record<string, unknown>>;
    return rows.map((row) => ({
      userId,
      guildId,
      media: JSON.parse(String(row.payload)) as Media,
      status: String(row.status) as TrackingStatus,
      currentChapter: row.current_chapter ? String(row.current_chapter) : null,
      lastChapterId: row.last_chapter_id ? String(row.last_chapter_id) : null,
      favorite: Boolean(row.favorite),
      alerts: Boolean(row.alerts),
      createdAt: String(row.created_at)
    }));
  }
  allAlerting(): TrackedTitle[] {
    const rows = this.db.prepare('SELECT t.*,m.payload FROM tracking t JOIN media m ON m.id=t.media_id WHERE t.alerts=1').all() as Array<
      Record<string, unknown>
    >;
    return rows.map((row) => ({
      userId: String(row.user_id),
      guildId: String(row.guild_id),
      media: JSON.parse(String(row.payload)) as Media,
      status: String(row.status) as TrackingStatus,
      currentChapter: row.current_chapter ? String(row.current_chapter) : null,
      lastChapterId: row.last_chapter_id ? String(row.last_chapter_id) : null,
      favorite: Boolean(row.favorite),
      alerts: Boolean(row.alerts),
      createdAt: String(row.created_at)
    }));
  }
  markRelease(mediaId: string, chapter: Chapter): boolean {
    const result = this.db
      .prepare('INSERT OR IGNORE INTO releases(media_id,chapter_id,payload,seen_at) VALUES(?,?,?,?)')
      .run(mediaId, chapter.id, JSON.stringify(chapter), new Date().toISOString());
    return result.changes > 0;
  }
  setLastChapter(userId: string, guildId: string, mediaId: string, chapterId: string): void {
    this.db
      .prepare('UPDATE tracking SET last_chapter_id=? WHERE user_id=? AND guild_id=? AND media_id=?')
      .run(chapterId, userId, guildId, mediaId);
  }
  setReminder(reminder: Reminder): void {
    this.db
      .prepare(
        'INSERT INTO reminders(user_id,guild_id,channel_id,kind,enabled) VALUES(?,?,?,?,?) ON CONFLICT(user_id,guild_id,kind) DO UPDATE SET channel_id=excluded.channel_id,enabled=excluded.enabled'
      )
      .run(reminder.userId, reminder.guildId, reminder.channelId, reminder.kind, reminder.enabled ? 1 : 0);
  }
  listReminders(kind: Reminder['kind']): Reminder[] {
    const rows = this.db.prepare('SELECT * FROM reminders WHERE kind=? AND enabled=1').all(kind) as Array<Record<string, unknown>>;
    return rows.map((row) => ({
      userId: String(row.user_id),
      guildId: String(row.guild_id),
      channelId: String(row.channel_id),
      kind,
      enabled: true
    }));
  }
  getReminder(userId: string, guildId: string, kind: Reminder['kind']): Reminder | null {
    const row = this.db.prepare('SELECT * FROM reminders WHERE user_id=? AND guild_id=? AND kind=?').get(userId, guildId, kind) as
      Record<string, unknown> | undefined;
    return row ? { userId, guildId, channelId: String(row.channel_id), kind, enabled: Boolean(row.enabled) } : null;
  }
  close(): void {
    this.db.close();
  }
}
