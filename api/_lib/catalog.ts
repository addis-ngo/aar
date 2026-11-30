import type { IncomingMessage, ServerResponse } from 'http';

export interface CatalogAlbum {
  externalId: string;
  source: 'spotify' | 'itunes';
  title: string;
  artist: string;
  releaseYear: string;
  coverUrl: string;
  genres: string[];
}

export interface ServerlessRequest extends IncomingMessage {
  query?: Record<string, string | string[] | undefined>;
}

export interface ServerlessResponse extends ServerResponse {
  status?: (code: number) => ServerlessResponse;
  json?: (body: unknown) => void;
}

export function sendJson(res: ServerlessResponse, statusCode: number, body: unknown): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

export function getQueryString(
  req: ServerlessRequest,
  key: string
): string {
  const fromQueryObj = req.query?.[key];
  if (typeof fromQueryObj === 'string') return fromQueryObj;
  if (Array.isArray(fromQueryObj) && typeof fromQueryObj[0] === 'string') {
    return fromQueryObj[0];
  }
  if (req.url) {
    try {
      const parsed = new URL(req.url, 'http://localhost');
      return parsed.searchParams.get(key) ?? '';
    } catch {
      return '';
    }
  }
  return '';
}

interface SpotifyTokenCache {
  token: string;
  expiresAt: number;
}

let spotifyTokenCache: SpotifyTokenCache | null = null;

async function getSpotifyToken(): Promise<string | null> {
  const clientId = process.env.SPOTIFY_CLIENT_ID?.trim();
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    return null;
  }

  const now = Date.now();
  if (spotifyTokenCache && spotifyTokenCache.expiresAt > now + 30_000) {
    return spotifyTokenCache.token;
  }

  const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  const response = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basicAuth}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  });

  if (!response.ok) {
    throw new Error(`Spotify token request failed (${response.status})`);
  }

  const data = (await response.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) {
    throw new Error('Spotify token response missing access_token');
  }

  spotifyTokenCache = {
    token: data.access_token,
    expiresAt: now + (data.expires_in ?? 3600) * 1000,
  };
  return spotifyTokenCache.token;
}

function sanitizeId(raw: unknown): string {
  return String(raw ?? '')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 128);
}

function sanitizeYear(raw: unknown): string {
  const match = String(raw ?? '').match(/\d{4}/);
  return match ? match[0] : '';
}

function sanitizeHttpsUrl(raw: unknown): string {
  const url = String(raw ?? '').trim();
  if (!url.startsWith('https://')) {
    return '';
  }
  return url.slice(0, 500);
}

async function searchSpotifyAlbums(query: string, token: string): Promise<CatalogAlbum[]> {
  const url = `https://api.spotify.com/v1/search?q=${encodeURIComponent(query)}&type=album&limit=10`;
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) {
    const errBody = await response.text().catch(() => '');
    throw new Error(`Spotify search failed (${response.status})${errBody ? `: ${errBody}` : ''}`);
  }

  const data = (await response.json()) as {
    albums?: {
      items?: Array<{
        id?: string;
        name?: string;
        artists?: Array<{ name?: string }>;
        release_date?: string;
        images?: Array<{ url?: string; width?: number }>;
      }>;
    };
  };

  const items = data.albums?.items ?? [];
  return items
    .map((item): CatalogAlbum | null => {
      const externalId = sanitizeId(item.id);
      const title = String(item.name ?? '').trim().slice(0, 200);
      const artist = (item.artists ?? [])
        .map((a) => a.name?.trim())
        .filter(Boolean)
        .join(', ')
        .slice(0, 200);
      const sortedImages = [...(item.images ?? [])].sort(
        (a, b) => (b.width ?? 0) - (a.width ?? 0)
      );
      const coverUrl = sanitizeHttpsUrl(sortedImages[0]?.url);
      if (!externalId || !title || !artist || !coverUrl) {
        return null;
      }
      return {
        externalId,
        source: 'spotify',
        title,
        artist,
        releaseYear: sanitizeYear(item.release_date),
        coverUrl,
        genres: [],
      };
    })
    .filter((album): album is CatalogAlbum => album !== null);
}

async function searchItunesAlbums(query: string): Promise<CatalogAlbum[]> {
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&entity=album&limit=12`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Catalog search failed (${response.status})`);
  }

  const data = (await response.json()) as {
    results?: Array<{
      collectionId?: number;
      collectionName?: string;
      artistName?: string;
      releaseDate?: string;
      artworkUrl100?: string;
    }>;
  };

  const results = data.results ?? [];
  return results
    .map((item): CatalogAlbum | null => {
      const externalId = sanitizeId(item.collectionId);
      const title = String(item.collectionName ?? '').trim().slice(0, 200);
      const artist = String(item.artistName ?? '').trim().slice(0, 200);
      const highResArtwork = String(item.artworkUrl100 ?? '')
        .replace('http://', 'https://')
        .replace('100x100bb.jpg', '600x600bb.jpg');
      const coverUrl = sanitizeHttpsUrl(highResArtwork);
      if (!externalId || !title || !artist || !coverUrl) {
        return null;
      }
      return {
        externalId,
        source: 'itunes',
        title,
        artist,
        releaseYear: sanitizeYear(item.releaseDate),
        coverUrl,
        genres: [],
      };
    })
    .filter((album): album is CatalogAlbum => album !== null);
}

async function fetchSpotifyTracks(externalId: string, token: string): Promise<string[]> {
  const tracks: string[] = [];
  let nextUrl: string | null = `https://api.spotify.com/v1/albums/${encodeURIComponent(externalId)}/tracks?limit=10`;
  let pages = 0;

  while (nextUrl && tracks.length < 100 && pages < 10) {
    if (!nextUrl.startsWith('https://api.spotify.com/')) {
      break;
    }
    const response = await fetch(nextUrl, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!response.ok) {
      const errBody = await response.text().catch(() => '');
      throw new Error(
        `Spotify tracks request failed (${response.status})${errBody ? `: ${errBody}` : ''}`
      );
    }
    const data = (await response.json()) as {
      items?: Array<{ name?: string }>;
      next?: string | null;
    };
    for (const track of data.items ?? []) {
      const name = String(track.name ?? '').trim().slice(0, 160);
      if (name) {
        tracks.push(name);
      }
      if (tracks.length >= 100) break;
    }
    nextUrl = typeof data.next === 'string' ? data.next : null;
    pages += 1;
  }

  return tracks;
}

async function fetchItunesTracks(externalId: string): Promise<string[]> {
  const url = `https://itunes.apple.com/lookup?id=${encodeURIComponent(externalId)}&entity=song&limit=100`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Catalog tracks request failed (${response.status})`);
  }
  const data = (await response.json()) as {
    results?: Array<{ wrapperType?: string; trackName?: string }>;
  };
  const results = data.results ?? [];
  return results
    .filter((item) => item.wrapperType === 'track')
    .map((track) => String(track.trackName ?? '').trim().slice(0, 160))
    .filter(Boolean)
    .slice(0, 100);
}

export async function searchCatalogAlbums(
  rawQuery: string
): Promise<{ provider: 'spotify' | 'itunes'; albums: CatalogAlbum[] }> {
  try {
    const token = await getSpotifyToken();
    if (token) {
      const albums = await searchSpotifyAlbums(rawQuery, token);
      return { provider: 'spotify', albums };
    }
  } catch (spotifyErr) {
    console.error('Spotify search error, falling back to catalog:', spotifyErr);
  }

  const albums = await searchItunesAlbums(rawQuery);
  return { provider: 'itunes', albums };
}

export async function fetchAlbumTracksAndGenres(
  source: 'spotify' | 'itunes',
  externalId: string
): Promise<{ tracks: string[]; genres: string[] }> {
  if (source === 'spotify') {
    const token = await getSpotifyToken();
    if (!token) {
      throw new Error('Spotify credentials are not configured on the server.');
    }
    const tracks = await fetchSpotifyTracks(externalId, token);
    return { tracks, genres: [] };
  }

  const tracks = await fetchItunesTracks(externalId);
  return { tracks, genres: [] };
}

export async function resolveCatalogGenres(_params: {
  source: string;
  externalId: string;
  title: string;
  artist: string;
}): Promise<string[]> {
  return [];
}
