import { AlbumReview } from '../types';

export function getSpotifyAlbumUrl(
  album: Pick<AlbumReview, 'source' | 'externalId' | 'title' | 'artist'>
): string {
  if (album.source === 'spotify' && /^[a-zA-Z0-9_-]{1,128}$/.test(album.externalId)) {
    return `https://open.spotify.com/album/${encodeURIComponent(album.externalId)}`;
  }
  const query = `${album.title} ${album.artist}`.trim();
  return `https://open.spotify.com/search/${encodeURIComponent(query)}`;
}
