import { existsSync } from 'node:fs';
import { basename } from 'node:path';
import { unzipSync } from 'fflate';
import { readFileSync } from 'node:fs';
import type { Client, Guild, GuildEmoji } from 'discord.js';
import type { Config } from '../config.js';
import type { Logger } from 'pino';

export class EmojiService {
  private readonly values = new Map<string, string>();
  private readonly aliases: Record<string, string> = {
    mochi: '13827_cinnamonrollsnack',
    manga: '767424_olocyanbook',
    manhwa: '67596_bluekawaiicharacter',
    manhua: '78623_happypudding',
    read: '767424_olocyanbook',
    bell: '602826_olocyanbell',
    quiet: '7544_moonoutline',
    bookmark: '994826_olocyanpin',
    completed: '30257_olocyancheckmark',
    paused: '57410_timer',
    sparkle: '899948_olocyansparkles'
  };
  constructor(
    private readonly config: Config,
    private readonly logger: Logger
  ) {}
  async prepare(client: Client<true>): Promise<void> {
    if (!this.config.EMOJI_UPLOAD || !existsSync(this.config.EMOJIS_ZIP)) return;
    const target = this.config.EMOJI_GUILD_ID ? client.guilds.cache.get(this.config.EMOJI_GUILD_ID) : undefined;
    if (this.config.EMOJI_GUILD_ID && !target) {
      this.logger.warn({ guildId: this.config.EMOJI_GUILD_ID }, 'The configured emoji guild is not available');
      return;
    }
    if (target) {
      await this.uploadToGuild(target);
      return;
    }
    for (const guild of client.guilds.cache.values()) await this.uploadToGuild(guild);
  }
  resolve(name: string, fallback: string): string {
    return this.values.get(name.toLowerCase()) ?? fallback;
  }
  private async uploadToGuild(guild: Guild): Promise<void> {
    if (!guild.members.me?.permissions.has('ManageGuildExpressions')) {
      this.logger.warn({ guildId: guild.id }, 'Cannot upload emojis without Manage Expressions permission');
      return;
    }
    const archive = unzipSync(readFileSync(this.config.EMOJIS_ZIP));
    for (const [path, data] of Object.entries(archive)) {
      if (!/\.(png|gif|jpg|jpeg|webp)$/i.test(path)) continue;
      const name = basename(path)
        .replace(/\.[^.]+$/, '')
        .toLowerCase()
        .replace(/[^a-z0-9_]/g, '_')
        .slice(0, 32);
      if (!name) continue;
      let emoji: GuildEmoji | undefined = guild.emojis.cache.find((item) => item.name === name);
      try {
        emoji ??= await guild.emojis.create({ attachment: Buffer.from(data), name, reason: 'MochiReads custom emoji setup' });
        this.values.set(name, emoji.toString());
      } catch (error) {
        this.logger.warn({ error, guildId: guild.id, name }, 'Could not upload custom emoji');
      }
    }
    for (const [alias, uploadedName] of Object.entries(this.aliases)) {
      const value = this.values.get(uploadedName);
      if (value) this.values.set(alias, value);
    }
  }
}
