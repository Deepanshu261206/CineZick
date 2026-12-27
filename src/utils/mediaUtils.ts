import type { ArtworkMotif, Genre, MediaItem, MediaType, PosterArtworkSpec } from '../types/media.ts';

const ARTWORK_MOTIFS: ArtworkMotif[] = [
  'monolith',
  'horizon',
  'aperture',
  'waves',
  'orbit',
  'corridor',
  'rain',
  'prism',
  'ridge',
  'eclipse',
  'grid',
  'mirror',
];

const GENRE_PALETTES: Record<Genre, { base: string; secondary: string; accent: string; glow: string }> = {
  Action: { base: '#0d131d', secondary: '#1c2a3a', accent: '#647cff', glow: '#56b4e9' },
  Thriller: { base: '#0e1118', secondary: '#1c2233', accent: '#7282ff', glow: '#9b8aff' },
  Horror: { base: '#12101a', secondary: '#231e36', accent: '#9b8aff', glow: '#c3b5ff' },
  Romance: { base: '#101522', secondary: '#222845', accent: '#8d7eff', glow: '#a699ff' },
  'Sci-Fi': { base: '#0f131f', secondary: '#1b263d', accent: '#647cff', glow: '#8aa0ff' },
  Drama: { base: '#10131e', secondary: '#1d243b', accent: '#647cff', glow: '#9b8aff' },
  Mystery: { base: '#0f121b', secondary: '#1e2438', accent: '#7b8cff', glow: '#9b8aff' },
  Crime: { base: '#11121a', secondary: '#1e2030', accent: '#647cff', glow: '#7b88ff' },
};

export function hashEntityId(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return hash % 10000;
}

export function buildDeterministicArtwork(id: string, genres: Genre[]): PosterArtworkSpec {
  const seed = hashEntityId(id);
  const primaryGenre = genres[0] ?? 'Drama';
  const palette = GENRE_PALETTES[primaryGenre];
  const motif = ARTWORK_MOTIFS[seed % ARTWORK_MOTIFS.length];
  return {
    motif,
    baseColor: palette.base,
    secondaryColor: palette.secondary,
    accentColor: palette.accent,
    glowColor: palette.glow,
    seed,
  };
}

export function buildMediaDedupKey(title: string, releaseYear: number | undefined, type: MediaType): string {
  const normalizedTitle = title
    .toLowerCase()
    .replace(/\s*\(\d{4}(?:\s+(?:film|tv series))?\)\s*$/i, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return `${type}:${normalizedTitle}:${releaseYear ?? 'unknown'}`;
}

export function mergeMediaItems(existing: MediaItem, incoming: MediaItem): MediaItem {
  const preferIncoming =
    incoming.popularityScore > existing.popularityScore ||
    (!existing.posterUrl && Boolean(incoming.posterUrl));

  const primary = preferIncoming ? incoming : existing;
  const secondary = preferIncoming ? existing : incoming;

  const genres = Array.from(new Set([...primary.genres, ...secondary.genres]));
  const rawGenres = Array.from(new Set([...(primary.rawGenres ?? []), ...(secondary.rawGenres ?? [])]));

  return {
    ...primary,
    genres,
    rawGenres: rawGenres.length > 0 ? rawGenres : undefined,
    releaseYear: primary.releaseYear ?? secondary.releaseYear,
    releaseDate: primary.releaseDate ?? secondary.releaseDate,
    addedAt: primary.addedAt ?? secondary.addedAt,
    runtimeMinutes: primary.runtimeMinutes ?? secondary.runtimeMinutes,
    seasons: primary.seasons ?? secondary.seasons,
    episodes: primary.episodes ?? secondary.episodes,
    synopsis: primary.synopsis ?? secondary.synopsis,
    directorOrCreator: primary.directorOrCreator ?? secondary.directorOrCreator,
    directors: primary.directors ?? secondary.directors,
    language: primary.language ?? secondary.language,
    country: primary.country ?? secondary.country,
    posterUrl: primary.posterUrl ?? secondary.posterUrl,
    posterAttribution: primary.posterAttribution ?? secondary.posterAttribution,
    backdropUrl: primary.backdropUrl ?? secondary.backdropUrl,
    backdropAttribution: primary.backdropAttribution ?? secondary.backdropAttribution,
    trendingRank: primary.trendingRank ?? secondary.trendingRank,
    trendingViews: primary.trendingViews ?? secondary.trendingViews,
    trendingDate: primary.trendingDate ?? secondary.trendingDate,
    trendingSource: primary.trendingSource ?? secondary.trendingSource,
    popularityScore: Math.max(primary.popularityScore, secondary.popularityScore),
  };
}

/**
 * Deduplicates an array of MediaItem entries by both entity ID and normalized (title, releaseYear, type).
 */
export function deduplicateMediaItems(items: MediaItem[]): MediaItem[] {
  const byId = new Map<string, MediaItem>();
  const idByCompositeKey = new Map<string, string>();

  for (const item of items) {
    const existingById = byId.get(item.id);
    if (existingById) {
      byId.set(item.id, mergeMediaItems(existingById, item));
      continue;
    }

    const compositeKey = buildMediaDedupKey(item.title, item.releaseYear, item.type);
    const existingIdForKey = idByCompositeKey.get(compositeKey);
    if (existingIdForKey && byId.has(existingIdForKey)) {
      const merged = mergeMediaItems(byId.get(existingIdForKey)!, item);
      byId.set(existingIdForKey, merged);
      continue;
    }

    byId.set(item.id, item);
    idByCompositeKey.set(compositeKey, item.id);
  }

  return Array.from(byId.values());
}
