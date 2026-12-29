import type { ArtworkMotif, Genre, MediaItem, MediaType, PosterArtworkSpec } from '../types/media.ts';
import { buildDeterministicArtwork } from './mediaUtils.ts';

export const CONTINUE_WATCHING_STORAGE_KEY = 'cinezick_continue_watching_v1';
export const MAX_CONTINUE_WATCHING_ITEMS = 12;

const VALID_GENRES = new Set<Genre>([
  'Action',
  'Thriller',
  'Horror',
  'Romance',
  'Sci-Fi',
  'Drama',
  'Mystery',
  'Crime',
]);

const VALID_MOTIFS = new Set<ArtworkMotif>([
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
]);

export interface ContinueWatchingEntry {
  id: string;
  title: string;
  type: MediaType;
  posterUrl?: string;
  backdropUrl?: string;
  releaseYear?: number;
  rating?: number;
  genres: Genre[];
  artwork: PosterArtworkSpec;
  season?: number;
  episode?: number;
  episodeName?: string;
  totalEpisodes?: number;
  seasonEpisodeCount?: number;
  updatedAt: number;
}

export interface WatchProgressInput {
  season?: number;
  episode?: number;
  episodeName?: string;
  totalEpisodes?: number;
  seasonEpisodeCount?: number;
}

function isSafeString(value: unknown, maxLen = 300): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= maxLen;
}

function isSafeImageUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 500) return false;
  if (trimmed.startsWith('/api/metadata/image/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function sanitizePositiveInt(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  const floored = Math.floor(value);
  return floored >= 1 && floored <= 500 ? floored : undefined;
}

function sanitizeArtwork(value: unknown, id: string, genres: Genre[]): PosterArtworkSpec {
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if (
      typeof obj.motif === 'string' &&
      VALID_MOTIFS.has(obj.motif as ArtworkMotif) &&
      typeof obj.baseColor === 'string' &&
      typeof obj.secondaryColor === 'string' &&
      typeof obj.accentColor === 'string' &&
      typeof obj.glowColor === 'string' &&
      typeof obj.seed === 'number' &&
      Number.isFinite(obj.seed)
    ) {
      return {
        motif: obj.motif as ArtworkMotif,
        baseColor: obj.baseColor,
        secondaryColor: obj.secondaryColor,
        accentColor: obj.accentColor,
        glowColor: obj.glowColor,
        seed: obj.seed,
      };
    }
  }
  return buildDeterministicArtwork(id, genres);
}

export function createContinueWatchingEntry(
  item: MediaItem,
  progress: WatchProgressInput = {},
  now: number = Date.now()
): ContinueWatchingEntry {
  const isTv = item.type === 'tv';
  const resolvedSeason = isTv ? sanitizePositiveInt(progress.season) ?? 1 : undefined;
  const matchingSeasonCount = isTv
    ? item.seasonList?.find((s) => s.seasonNumber === resolvedSeason)?.episodeCount
    : undefined;
  return {
    id: item.id,
    title: item.title,
    type: item.type,
    posterUrl: item.posterUrl,
    backdropUrl: item.backdropUrl,
    releaseYear: item.releaseYear,
    rating: item.rating,
    genres: item.genres,
    artwork: item.artwork,
    season: resolvedSeason,
    episode: isTv ? sanitizePositiveInt(progress.episode) ?? 1 : undefined,
    episodeName:
      isTv && typeof progress.episodeName === 'string' && progress.episodeName.trim()
        ? progress.episodeName.trim().slice(0, 140)
        : undefined,
    totalEpisodes: isTv
      ? sanitizePositiveInt(progress.totalEpisodes ?? item.episodes)
      : undefined,
    seasonEpisodeCount: isTv
      ? sanitizePositiveInt(progress.seasonEpisodeCount ?? matchingSeasonCount)
      : undefined,
    updatedAt: now,
  };
}

export function upsertContinueWatching(
  list: ContinueWatchingEntry[],
  incoming: ContinueWatchingEntry,
  maxItems: number = MAX_CONTINUE_WATCHING_ITEMS
): ContinueWatchingEntry[] {
  const existing = list.find((entry) => entry.id === incoming.id);
  const merged: ContinueWatchingEntry =
    existing && incoming.type === 'tv'
      ? {
          ...existing,
          ...incoming,
          posterUrl: incoming.posterUrl ?? existing.posterUrl,
          backdropUrl: incoming.backdropUrl ?? existing.backdropUrl,
          season: incoming.season ?? existing.season ?? 1,
          episode: incoming.episode ?? existing.episode ?? 1,
          episodeName:
            incoming.episodeName !== undefined
              ? incoming.episodeName
              : existing.season === incoming.season && existing.episode === incoming.episode
                ? existing.episodeName
                : undefined,
          totalEpisodes: incoming.totalEpisodes ?? existing.totalEpisodes,
          seasonEpisodeCount:
            incoming.seasonEpisodeCount ??
            (existing.season === incoming.season ? existing.seasonEpisodeCount : undefined),
        }
      : {
          ...existing,
          ...incoming,
          posterUrl: incoming.posterUrl ?? existing?.posterUrl,
          backdropUrl: incoming.backdropUrl ?? existing?.backdropUrl,
        };

  const rest = list.filter((entry) => entry.id !== incoming.id);
  return [merged, ...rest].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, maxItems);
}

export function removeContinueWatching(
  list: ContinueWatchingEntry[],
  id: string
): ContinueWatchingEntry[] {
  return list.filter((entry) => entry.id !== id);
}

export function parseContinueWatching(raw: string | null): ContinueWatchingEntry[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];

    const entries: ContinueWatchingEntry[] = [];
    const seen = new Set<string>();

    for (const rawEntry of parsed) {
      if (!rawEntry || typeof rawEntry !== 'object') continue;
      const obj = rawEntry as Record<string, unknown>;
      if (!isSafeString(obj.id, 64) || !isSafeString(obj.title, 200)) continue;
      if (obj.type !== 'movie' && obj.type !== 'tv') continue;
      if (seen.has(obj.id)) continue;

      const updatedAt =
        typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt) && obj.updatedAt > 0
          ? obj.updatedAt
          : 0;
      if (!updatedAt) continue;

      const genres = Array.isArray(obj.genres)
        ? obj.genres.filter((g): g is Genre => typeof g === 'string' && VALID_GENRES.has(g as Genre))
        : [];

      const season = obj.type === 'tv' ? sanitizePositiveInt(obj.season) ?? 1 : undefined;
      const episode = obj.type === 'tv' ? sanitizePositiveInt(obj.episode) ?? 1 : undefined;
      const episodeName =
        obj.type === 'tv' && isSafeString(obj.episodeName, 140) ? obj.episodeName.trim() : undefined;
      const totalEpisodes =
        obj.type === 'tv' ? sanitizePositiveInt(obj.totalEpisodes) : undefined;
      const seasonEpisodeCount =
        obj.type === 'tv' ? sanitizePositiveInt(obj.seasonEpisodeCount) : undefined;

      seen.add(obj.id);
      entries.push({
        id: obj.id.trim(),
        title: obj.title.trim(),
        type: obj.type,
        posterUrl: isSafeImageUrl(obj.posterUrl) ? obj.posterUrl.trim() : undefined,
        backdropUrl: isSafeImageUrl(obj.backdropUrl) ? obj.backdropUrl.trim() : undefined,
        releaseYear:
          typeof obj.releaseYear === 'number' &&
          Number.isInteger(obj.releaseYear) &&
          obj.releaseYear >= 1880 &&
          obj.releaseYear <= 2035
            ? obj.releaseYear
            : undefined,
        rating:
          typeof obj.rating === 'number' &&
          Number.isFinite(obj.rating) &&
          obj.rating >= 0 &&
          obj.rating <= 10
            ? Number(obj.rating.toFixed(1))
            : undefined,
        genres,
        artwork: sanitizeArtwork(obj.artwork, obj.id, genres),
        season,
        episode,
        episodeName,
        totalEpisodes,
        seasonEpisodeCount,
        updatedAt,
      });
    }

    return entries
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, MAX_CONTINUE_WATCHING_ITEMS);
  } catch {
    return [];
  }
}

export function entryToFallbackMediaItem(entry: ContinueWatchingEntry): MediaItem {
  return {
    id: entry.id,
    title: entry.title,
    type: entry.type,
    releaseYear: entry.releaseYear,
    rating: entry.rating,
    genres: entry.genres,
    cast: [],
    posterUrl: entry.posterUrl,
    backdropUrl: entry.backdropUrl,
    artwork: entry.artwork,
    popularityScore: 0,
  };
}

export function formatContinueWatchingSubtitle(entry: ContinueWatchingEntry): string {
  if (entry.type === 'tv') {
    const season = entry.season ?? 1;
    const episode = entry.episode ?? 1;
    const code = `S${season} E${episode}`;
    return entry.episodeName ? `${code} · ${entry.episodeName}` : code;
  }
  return entry.releaseYear ? `Movie · ${entry.releaseYear}` : 'Movie';
}
