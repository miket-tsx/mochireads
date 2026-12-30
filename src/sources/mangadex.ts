import type { Chapter, Media, MediaKind } from '../types.js';

const API = 'https://api.mangadex.org';
type MdResponse<T> = { data: T[]; total: number };
type MdManga = {
  id: string;
  type: 'manga';
  attributes: {
    title: Record<string, string>;
    altTitles: Record<string, string>[];
    description: Record<string, string>;
    status: string;
    year: number | null;
    tags: { attributes: { name: Record<string, string> } }[];
    contentRating: string;
    links?: Record<string, string>;
  };
  relationships: { type: string; id: string; attributes?: { fileName?: string } }[];
};
type MdChapter = {
  id: string;
  attributes: {
    chapter: string | null;
    title: string | null;
    volume: string | null;
    publishAt: string;
    translatedLanguage: string;
    externalUrl: string | null;
  };
  relationships: { type: string; attributes?: { name?: string } }[];
};

export class MangaDexClient {
  private readonly cache = new Map<string, { expires: number; value: Media[] }>();

  async search(query: string): Promise<Media[]> {
    const key = query.trim().toLowerCase();
    const cached = this.cache.get(key);
    if (cached && cached.expires > Date.now()) return cached.value;
    const url = new URL(`${API}/manga`);
    url.searchParams.set('title', query);
    url.searchParams.set('limit', '10');
    url.searchParams.set('includes[]', 'cover_art');
    url.searchParams.set('contentRating[]', 'safe');
    const data = await this.get<MdResponse<MdManga>>(url);
    const result = data.data.map((item) => this.map(item));
    this.cache.set(key, { expires: Date.now() + 3_600_000, value: result });
    return result;
  }

  async chapters(mediaId: string, language = 'en'): Promise<Chapter[]> {
    const url = new URL(`${API}/manga/${mediaId}/feed`);
    url.searchParams.set('limit', '20');
    url.searchParams.set('translatedLanguage[]', language);
    url.searchParams.set('order[publishAt]', 'desc');
    url.searchParams.set('includes[]', 'scanlation_group');
    const data = await this.get<MdResponse<MdChapter>>(url);
    return data.data.map((chapter) => ({
      id: chapter.id,
      mediaId,
      number: chapter.attributes.chapter,
      title: chapter.attributes.title,
      volume: chapter.attributes.volume,
      publishedAt: chapter.attributes.publishAt,
      url: chapter.attributes.externalUrl ?? `https://mangadex.org/chapter/${chapter.id}`,
      language: chapter.attributes.translatedLanguage,
      group: chapter.relationships.find((relationship) => relationship.type === 'scanlation_group')?.attributes?.name ?? null
    }));
  }

  private async get<T>(url: URL): Promise<T> {
    const response = await fetch(url, { headers: { accept: 'application/json', 'user-agent': 'MochiReads/1.0 (Discord manga tracker)' } });
    if (!response.ok) throw new Error(`MangaDex request failed with ${response.status}`);
    return (await response.json()) as T;
  }

  private map(item: MdManga): Media {
    const title = item.attributes.title.en ?? item.attributes.title['ja-ro'] ?? Object.values(item.attributes.title)[0] ?? 'Untitled';
    const origin = item.attributes.links?.mu ? 'MANHWA' : 'MANGA';
    const cover = item.relationships.find((relationship) => relationship.type === 'cover_art')?.attributes?.fileName;
    const coverUrl = cover ? `https://uploads.mangadex.org/covers/${item.id}/${cover}.256.jpg` : null;
    return {
      id: `mangadex:${item.id}`,
      title,
      altTitles: item.attributes.altTitles.flatMap((titles) => Object.values(titles)),
      description: item.attributes.description.en ?? Object.values(item.attributes.description)[0] ?? 'No synopsis is available yet.',
      kind: origin as MediaKind,
      status: item.attributes.status,
      year: item.attributes.year,
      genres: item.attributes.tags.map((tag) => tag.attributes.name.en ?? Object.values(tag.attributes.name)[0] ?? '').filter(Boolean),
      coverUrl,
      bannerUrl: coverUrl,
      url: `https://mangadex.org/title/${item.id}`,
      author: null,
      artist: null,
      source: 'mangadex',
      sourceId: item.id
    };
  }
}
