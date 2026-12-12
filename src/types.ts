export type AlbumSource = 'spotify' | 'itunes' | 'manual';

export interface CatalogAlbumResult {
  externalId: string;
  source: 'spotify' | 'itunes';
  title: string;
  artist: string;
  releaseYear: string;
  coverUrl: string;
  genres?: string[];
}

export interface AlbumReview {
  id: string;
  ownerUid: string;
  externalId: string;
  source: AlbumSource;
  title: string;
  artist: string;
  releaseYear: string;
  coverUrl: string;
  rating: number;
  thoughts: string;
  favoriteSongs: string[];
  tracklist: string[];
  genres: string[];
  isPublic: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export const GENRE_OPTIONS = [
  'Alt Pop',
  'Pop',
  'Religious',
  'Electronic',
  'Hip-Hop',
  'Indie Rock',
  'Jazz',
  'Musical',
  'Classical',
  'R&B',
  'Rock',
  'Metal',
  'Country',
  'Folk',
] as const;

export type GenreOption = (typeof GENRE_OPTIONS)[number];

export type SortMode = 'default' | 'rating-desc' | 'recent' | 'title-asc';
export type AppView = 'map' | 'analyze' | 'list';
