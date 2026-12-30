import type { Media, Recommendation } from '../types.js';

const ENDPOINT = 'https://graphql.anilist.co';
const SEARCH_QUERY = `query ($search: String, $id: Int, $page: Int, $perPage: Int) { Page(page: $page, perPage: $perPage) { media(search: $search, id: $id, type: MANGA, sort: SEARCH_MATCH) { id type format status countryOfOrigin chapters startDate { year } title { romaji english native userPreferred } synonyms description(asHtml: false) genres averageScore popularity coverImage { large extraLarge } bannerImage siteUrl isAdult } } }`;
const TRENDING_QUERY = `query { Page(page: 1, perPage: 10) { media(type: MANGA, sort: TRENDING_DESC) { id type format status countryOfOrigin chapters title { romaji english native userPreferred } synonyms description(asHtml: false) genres averageScore popularity coverImage { large extraLarge } bannerImage siteUrl isAdult } } }`;

type AniTitle = { romaji: string | null; english: string | null; native: string | null; userPreferred: string | null };
type AniMedia = {
  id: number;
  format: string | null;
  status: string | null;
  countryOfOrigin: string | null;
  chapters: number | null;
  startDate: { year: number | null } | null;
  title: AniTitle;
  synonyms: string[];
  description: string | null;
  genres: string[];
  averageScore: number | null;
  popularity: number | null;
  coverImage: { large: string | null; extraLarge: string | null } | null;
  bannerImage: string | null;
  siteUrl: string;
  isAdult: boolean;
};

export class AniListClient {
  private lastRequest = 0;
  private readonly cache = new Map<string, { expires: number; value: Media[] }>();

  async search(query: string): Promise<Media[]> {
    const key = query.trim().toLowerCase();
    const cached = this.cache.get(key);
    if (cached && cached.expires > Date.now()) return cached.value;
    const data = await this.request<{ data: { Page: { media: AniMedia[] } } }>(SEARCH_QUERY, { search: query, page: 1, perPage: 10 });
    const media = data.data.Page.media.filter((item) => !item.isAdult).map((item) => this.map(item));
    this.cache.set(key, { expires: Date.now() + 3_600_000, value: media });
    return media;
  }

  async trending(): Promise<Recommendation[]> {
    const data = await this.request<{ data: { Page: { media: AniMedia[] } } }>(TRENDING_QUERY, {});
    return data.data.Page.media
      .filter((item) => !item.isAdult)
      .map((item) => ({ media: this.map(item), reason: 'Trending with manga readers right now.' }));
  }

  private async request<T>(query: string, variables: Record<string, unknown>): Promise<T> {
    const wait = Math.max(0, 1_000 - (Date.now() - this.lastRequest));
    if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
    this.lastRequest = Date.now();
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const response = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ query, variables })
      });
      if (response.ok) return (await response.json()) as T;
      if (response.status === 429 || response.status >= 500) {
        await new Promise((resolve) => setTimeout(resolve, 1_000 * (attempt + 1)));
        continue;
      }
      throw new Error(`AniList request failed with ${response.status}`);
    }
    throw new Error('AniList is temporarily rate limited');
  }

  private map(item: AniMedia): Media {
    const title = item.title.userPreferred ?? item.title.english ?? item.title.romaji ?? item.title.native ?? 'Untitled';
    const kind = item.countryOfOrigin === 'KR' ? 'MANHWA' : item.countryOfOrigin === 'CN' ? 'MANHUA' : 'MANGA';
    return {
      id: `anilist:${item.id}`,
      title,
      altTitles: [item.title.english, item.title.romaji, item.title.native, ...item.synonyms].filter(
        (value): value is string => Boolean(value) && value !== title
      ),
      description: item.description ?? 'No synopsis is available yet.',
      kind,
      status: item.status ?? 'UNKNOWN',
      year: item.startDate?.year ?? null,
      genres: item.genres,
      coverUrl: item.coverImage?.extraLarge ?? item.coverImage?.large ?? null,
      bannerUrl: item.bannerImage,
      url: item.siteUrl,
      author: null,
      artist: null,
      source: 'anilist',
      sourceId: String(item.id)
    };
  }
}
