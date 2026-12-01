import { AlbumReview } from '../types';

function normalizeLookupText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\s+/g, ' ');
}

export function findMatchingRatedAlbum(
  candidate: {
    source?: string;
    externalId?: string;
    title: string;
    artist: string;
  },
  existingAlbums: AlbumReview[]
): AlbumReview | undefined {
  const cleanExternalId = candidate.externalId?.trim() ?? '';
  const cleanSource = candidate.source?.trim() ?? '';

  if (cleanExternalId && cleanSource) {
    const byExternalId = existingAlbums.find(
      (album) => album.externalId === cleanExternalId && album.source === cleanSource
    );
    if (byExternalId) {
      return byExternalId;
    }
  }

  const normalizedTitle = normalizeLookupText(candidate.title);
  const normalizedArtist = normalizeLookupText(candidate.artist);
  if (!normalizedTitle || !normalizedArtist) {
    return undefined;
  }

  return existingAlbums.find(
    (album) =>
      normalizeLookupText(album.title) === normalizedTitle &&
      normalizeLookupText(album.artist) === normalizedArtist
  );
}
