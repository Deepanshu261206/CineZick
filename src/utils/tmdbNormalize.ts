import type {
  CastMember,
  EpisodeSummary,
  Genre,
  MediaItem,
  MediaType,
  SeasonEpisodesPayload,
  SeasonSummary,
} from '../types/media.ts';
import { buildDeterministicArtwork, deduplicateMediaItems } from './mediaUtils.ts';

export const TMDB_IMAGE_BASE = '/api/metadata/image';
const SAFE_TMDB_PATH_RE = /^\/[a-zA-Z0-9_-]+\.(?:jpg|jpeg|png|webp)$/i;
export const VALID_TMDB_ID_RE = /^tmdb-(movie|tv)-(\d{1,12})$/i;

export interface TmdbMediaRecord {
  id?: number;
  media_type?: string;
  title?: string;
  name?: string;
  original_title?: string;
  original_name?: string;
  overview?: string;
  tagline?: string;
  release_date?: string;
  first_air_date?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  vote_average?: number;
  vote_count?: number;
  popularity?: number;
  genre_ids?: number[];
  genres?: Array<{ id?: number; name?: string }>;
  runtime?: number;
  episode_run_time?: number[];
  number_of_seasons?: number;
  number_of_episodes?: number;
  seasons?: Array<{
    season_number?: number;
    name?: string;
    episode_count?: number;
  }>;
  original_language?: string;
  production_countries?: Array<{ name?: string; iso_3166_1?: string }>;
  origin_country?: string[];
  created_by?: Array<{ name?: string }>;
  credits?: {
    cast?: Array<{
      name?: string;
      character?: string;
      profile_path?: string | null;
      order?: number;
    }>;
    crew?: Array<{ name?: string; job?: string }>;
  };
}

const TMDB_GENRE_ID_MAP: Record<number, Genre> = {
  28: 'Action', // Action
  12: 'Action', // Adventure
  10759: 'Action', // Action & Adventure (TV)
  53: 'Thriller', // Thriller
  27: 'Horror', // Horror
  10749: 'Romance', // Romance
  878: 'Sci-Fi', // Science Fiction
  10765: 'Sci-Fi', // Sci-Fi & Fantasy (TV)
  18: 'Drama', // Drama
  9648: 'Mystery', // Mystery
  80: 'Crime', // Crime
};

const TMDB_GENRE_NAME_MAP: Record<number, string> = {
  28: 'Action',
  12: 'Adventure',
  16: 'Animation',
  35: 'Comedy',
  80: 'Crime',
  99: 'Documentary',
  18: 'Drama',
  10751: 'Family',
  14: 'Fantasy',
  36: 'History',
  27: 'Horror',
  10402: 'Music',
  9648: 'Mystery',
  10749: 'Romance',
  878: 'Science Fiction',
  10770: 'TV Movie',
  53: 'Thriller',
  10752: 'War',
  37: 'Western',
  10759: 'Action & Adventure',
  10762: 'Kids',
  10763: 'News',
  10764: 'Reality',
  10765: 'Sci-Fi & Fantasy',
  10766: 'Soap',
  10767: 'Talk',
  10768: 'War & Politics',
};

export function buildTmdbImageUrl(
  path: string | null | undefined,
  size: 'w185' | 'w342' | 'w500' | 'w780' | 'w1280'
): string | undefined {
  if (typeof path !== 'string') return undefined;
  const trimmed = path.trim();
  if (!SAFE_TMDB_PATH_RE.test(trimmed)) return undefined;
  return `${TMDB_IMAGE_BASE}/${size}${trimmed}`;
}

export function parseTmdbEntityId(rawId: string): { mediaType: MediaType; numericId: string } | null {
  const match = rawId.trim().match(VALID_TMDB_ID_RE);
  if (!match) return null;
  return {
    mediaType: match[1].toLowerCase() === 'tv' ? 'tv' : 'movie',
    numericId: match[2],
  };
}

function parseYear(isoDate?: string): { releaseDate?: string; releaseYear?: number } {
  if (!isoDate) return {};
  const match = isoDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) {
    const yearOnly = isoDate.trim().match(/^(\d{4})$/);
    if (!yearOnly) return {};
    const year = Number(yearOnly[1]);
    return year >= 1880 && year <= 2035 ? { releaseYear: year } : {};
  }
  const year = Number(match[1]);
  if (!Number.isFinite(year) || year < 1880 || year > 2035) return {};
  return { releaseDate: isoDate.trim(), releaseYear: year };
}

function mapTmdbGenres(record: TmdbMediaRecord): { genres: Genre[]; rawGenres: string[] } {
  const mapped = new Set<Genre>();
  const raw: string[] = [];
  const seenRaw = new Set<string>();

  const pushRaw = (name?: string) => {
    const trimmed = name?.trim();
    if (!trimmed) return;
    const key = trimmed.toLowerCase();
    if (!seenRaw.has(key)) {
      seenRaw.add(key);
      raw.push(trimmed);
    }
  };

  for (const id of record.genre_ids ?? []) {
    if (TMDB_GENRE_ID_MAP[id]) mapped.add(TMDB_GENRE_ID_MAP[id]);
    pushRaw(TMDB_GENRE_NAME_MAP[id]);
  }

  for (const entry of record.genres ?? []) {
    if (typeof entry.id === 'number' && TMDB_GENRE_ID_MAP[entry.id]) {
      mapped.add(TMDB_GENRE_ID_MAP[entry.id]);
    }
    pushRaw(entry.name);
  }

  return { genres: Array.from(mapped), rawGenres: raw };
}

export interface NormalizeTmdbOptions {
  trendingRank?: number;
  trendingDate?: string;
  isEnriched?: boolean;
}

export function normalizeTmdbRecord(
  record: TmdbMediaRecord,
  fallbackType: MediaType,
  options: NormalizeTmdbOptions = {}
): MediaItem | null {
  if (typeof record.id !== 'number' || !Number.isInteger(record.id) || record.id <= 0) {
    return null;
  }

  const resolvedType: MediaType =
    record.media_type === 'tv' ? 'tv' : record.media_type === 'movie' ? 'movie' : fallbackType;

  const title = (
    resolvedType === 'tv'
      ? record.name || record.original_name || record.title
      : record.title || record.original_title || record.name
  )?.trim();

  if (!title) {
    return null;
  }

  const entityId = `tmdb-${resolvedType}-${record.id}`;
  const { releaseDate, releaseYear } = parseYear(
    resolvedType === 'tv' ? record.first_air_date : record.release_date
  );
  const { genres, rawGenres } = mapTmdbGenres(record);

  const posterUrl = buildTmdbImageUrl(record.poster_path, 'w500');
  const backdropUrl = buildTmdbImageUrl(record.backdrop_path, 'w1280') || posterUrl;

  const hasValidRating =
    typeof record.vote_average === 'number' &&
    Number.isFinite(record.vote_average) &&
    record.vote_average > 0 &&
    (record.vote_count ?? 0) >= 5;

  const directors =
    resolvedType === 'tv'
      ? (record.created_by ?? []).map((p) => p.name?.trim() || '').filter(Boolean)
      : (record.credits?.crew ?? [])
          .filter((p) => p.job === 'Director')
          .map((p) => p.name?.trim() || '')
          .filter(Boolean);

  const castProfiles: CastMember[] = (record.credits?.cast ?? [])
    .slice(0, 12)
    .map((p): CastMember | null => {
      const name = p.name?.trim();
      if (!name) return null;
      const character = p.character?.trim() || undefined;
      const profileUrl = buildTmdbImageUrl(p.profile_path, 'w185');
      return { name, character, profileUrl };
    })
    .filter((entry): entry is CastMember => entry !== null);

  const cast = castProfiles.slice(0, 10).map((p) => p.name);

  const countries =
    (record.production_countries ?? []).map((c) => c.name?.trim() || '').filter(Boolean).length > 0
      ? (record.production_countries ?? []).map((c) => c.name?.trim() || '').filter(Boolean)
      : (record.origin_country ?? []).filter(Boolean);

  const runtimeMinutes =
    resolvedType === 'movie' && typeof record.runtime === 'number' && record.runtime > 0
      ? Math.round(record.runtime)
      : undefined;

  const seasons =
    resolvedType === 'tv' && typeof record.number_of_seasons === 'number' && record.number_of_seasons > 0
      ? Math.round(record.number_of_seasons)
      : undefined;

  const episodes =
    resolvedType === 'tv' && typeof record.number_of_episodes === 'number' && record.number_of_episodes > 0
      ? Math.round(record.number_of_episodes)
      : undefined;

  const seasonList: SeasonSummary[] =
    resolvedType === 'tv' && Array.isArray(record.seasons)
      ? record.seasons
          .filter(
            (s): s is { season_number: number; name?: string; episode_count: number } =>
              typeof s.season_number === 'number' &&
              Number.isInteger(s.season_number) &&
              s.season_number >= 1 &&
              typeof s.episode_count === 'number' &&
              Number.isInteger(s.episode_count) &&
              s.episode_count >= 1
          )
          .map((s) => ({
            seasonNumber: s.season_number,
            name: s.name?.trim() || `Season ${s.season_number}`,
            episodeCount: s.episode_count,
          }))
          .sort((a, b) => a.seasonNumber - b.seasonNumber)
      : [];

  const pageUrl = `https://www.themoviedb.org/${resolvedType}/${record.id}`;

  return {
    id: entityId,
    title,
    type: resolvedType,
    releaseYear,
    releaseDate,
    addedAt: releaseDate,
    rating: hasValidRating ? Number(record.vote_average!.toFixed(1)) : undefined,
    runtimeMinutes,
    seasons,
    episodes,
    seasonList: seasonList.length > 0 ? seasonList : undefined,
    language: record.original_language ? record.original_language.toUpperCase() : undefined,
    country: countries.length > 0 ? countries.slice(0, 2).join(' / ') : undefined,
    genres,
    rawGenres: rawGenres.length > 0 ? rawGenres : undefined,
    tagline: record.tagline?.trim() || undefined,
    synopsis: record.overview?.trim() || undefined,
    directorOrCreator: directors.length > 0 ? directors.slice(0, 3).join(', ') : undefined,
    directors: directors.length > 0 ? directors.slice(0, 3) : undefined,
    cast,
    castProfiles: castProfiles.length > 0 ? castProfiles : undefined,
    posterUrl,
    posterAttribution: posterUrl
      ? {
          source: 'TMDB',
          fileName: `${title} poster`,
          filePageUrl: pageUrl,
          licenseShortName: 'TMDB Terms of Use',
          licenseUrl: 'https://www.themoviedb.org/api-terms-of-use',
          attributionRequired: true,
          commerciallyReusable: false,
        }
      : undefined,
    backdropUrl,
    backdropAttribution: backdropUrl
      ? {
          source: 'TMDB',
          fileName: `${title} backdrop`,
          filePageUrl: pageUrl,
          licenseShortName: 'TMDB Terms of Use',
          licenseUrl: 'https://www.themoviedb.org/api-terms-of-use',
          attributionRequired: true,
          commerciallyReusable: false,
        }
      : undefined,
    artwork: buildDeterministicArtwork(entityId, genres),
    sourceAttribution: {
      provider: 'tmdb',
      providerName: 'TMDB',
      entityId: String(record.id),
      entityUrl: pageUrl,
      licenseName: 'TMDB API Terms',
      licenseUrl: 'https://www.themoviedb.org/api-terms-of-use',
    },
    trendingRank: options.trendingRank,
    trendingDate: options.trendingDate,
    trendingSource: options.trendingRank ? 'TMDB Daily Trending' : undefined,
    isEnriched: options.isEnriched,
    popularityScore:
      typeof record.popularity === 'number' && Number.isFinite(record.popularity)
        ? Math.round(record.popularity)
        : 0,
  };
}

export function normalizeTmdbList(
  records: TmdbMediaRecord[],
  fallbackType: MediaType,
  options?: { assignTrendingRanks?: boolean; trendingDate?: string }
): MediaItem[] {
  const items: MediaItem[] = [];
  for (const record of records) {
    if (record.media_type && record.media_type !== 'movie' && record.media_type !== 'tv') {
      continue;
    }
    const item = normalizeTmdbRecord(record, fallbackType, {
      trendingDate: options?.trendingDate,
    });
    if (item && item.releaseYear) {
      items.push(item);
    }
  }
  const unique = deduplicateMediaItems(items);
  if (!options?.assignTrendingRanks) {
    return unique;
  }
  return unique.map((item, idx) => ({
    ...item,
    trendingRank: idx + 1,
    trendingSource: 'TMDB Daily Trending',
  }));
}

export interface TmdbEpisodeRecord {
  episode_number?: number;
  name?: string;
  overview?: string;
  runtime?: number | null;
  air_date?: string | null;
  still_path?: string | null;
}

export interface TmdbSeasonResponse {
  season_number?: number;
  name?: string;
  episodes?: TmdbEpisodeRecord[];
}

export function normalizeTmdbSeason(
  record: TmdbSeasonResponse,
  showId: string,
  fallbackSeasonNumber: number
): SeasonEpisodesPayload {
  const seasonNumber =
    typeof record.season_number === 'number' &&
    Number.isInteger(record.season_number) &&
    record.season_number >= 1
      ? record.season_number
      : fallbackSeasonNumber;

  const episodes: EpisodeSummary[] = Array.isArray(record.episodes)
    ? record.episodes
        .filter(
          (ep): ep is TmdbEpisodeRecord & { episode_number: number } =>
            typeof ep.episode_number === 'number' &&
            Number.isInteger(ep.episode_number) &&
            ep.episode_number >= 1
        )
        .map((ep) => {
          const { releaseDate } = parseYear(ep.air_date ?? undefined);
          const runtimeMinutes =
            typeof ep.runtime === 'number' && Number.isFinite(ep.runtime) && ep.runtime > 0
              ? Math.round(ep.runtime)
              : undefined;
          const stillUrl = buildTmdbImageUrl(ep.still_path, 'w342');
          return {
            episodeNumber: ep.episode_number,
            name: ep.name?.trim() || `Episode ${ep.episode_number}`,
            overview: ep.overview?.trim() || undefined,
            runtimeMinutes,
            airDate: releaseDate,
            stillUrl,
          };
        })
        .sort((a, b) => a.episodeNumber - b.episodeNumber)
    : [];

  return {
    showId,
    seasonNumber,
    name: record.name?.trim() || `Season ${seasonNumber}`,
    episodes,
  };
}

