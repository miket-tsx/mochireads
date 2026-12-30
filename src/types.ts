export type MediaKind = 'MANGA' | 'MANHWA' | 'MANHUA' | 'NOVEL' | 'OTHER';
export type TrackingStatus = 'reading' | 'completed' | 'paused' | 'dropped' | 'plan_to_read';

export interface Media {
  id: string;
  title: string;
  altTitles: string[];
  description: string;
  kind: MediaKind;
  status: string;
  year: number | null;
  genres: string[];
  coverUrl: string | null;
  bannerUrl: string | null;
  url: string;
  author: string | null;
  artist: string | null;
  source: 'mangadex' | 'anilist';
  sourceId: string;
  releaseSourceId?: string;
}

export interface Chapter {
  id: string;
  mediaId: string;
  number: string | null;
  title: string | null;
  volume: string | null;
  publishedAt: string;
  url: string;
  language: string;
  group: string | null;
}

export interface Recommendation {
  media: Media;
  reason: string;
}
