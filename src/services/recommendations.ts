import type { AniListClient } from '../sources/anilist.js';
import type { Database } from './database.js';
import type { Recommendation } from '../types.js';

export async function getRecommendation(
  aniList: AniListClient,
  database: Database,
  userId: string,
  guildId: string
): Promise<Recommendation | null> {
  const tracked = new Set(database.list(userId, guildId).map((item) => item.media.title.toLowerCase()));
  const choices = await aniList.trending();
  const choice = choices.find((item) => !tracked.has(item.media.title.toLowerCase()));
  if (!choice) return null;
  database.saveMedia(choice.media);
  return choice;
}
