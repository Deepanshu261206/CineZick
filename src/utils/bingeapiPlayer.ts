import type { MediaItem, MediaType, SeasonSummary } from '../types/media.ts';
import { parseTmdbEntityId } from './tmdbNormalize.ts';

export const BINGEAPI_ORIGIN = 'https://bingeapi.st';
export const DEFAULT_SUB_LANG = 'eng';
export const DEFAULT_SUB_OS = '1';
export const DEFAULT_SERVERS = '80,87,95,84,88,94,96,93,92,91,86,85,82,81';
export const DEFAULT_RIGHT_CLICK = '0';

const NUMERIC_ID_RE = /^\d{1,12}$/;
const SUB_LANG_RE = /^[a-z]{2,3}$/i;
const SERVERS_LIST_RE = /^\d+(?:,\d+)*$/;

export interface BingeapiEmbedOptions {
  mediaType: MediaType;
  id: string;
  season?: number;
  episode?: number;
  subLang?: string;
  subOs?: string;
  servers?: string;
  rightClick?: string;
  title?: '0' | '1';
  resume?: '0' | '1';
  next?: '0' | '1';
  autonext?: '0' | '1';
  episodes?: '0' | '1';
}

export function sanitizePositiveInt(value: number | undefined, fallback = 1): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  const floored = Math.floor(value);
  return floored >= 1 ? floored : fallback;
}

export function buildBingeapiEmbedUrl(options: BingeapiEmbedOptions): string | null {
  const cleanId = options.id.trim();
  if (!NUMERIC_ID_RE.test(cleanId)) {
    return null;
  }

  const basePath =
    options.mediaType === 'tv'
      ? `/embed/tv/${cleanId}/${sanitizePositiveInt(options.season, 1)}/${sanitizePositiveInt(options.episode, 1)}`
      : `/embed/movie/${cleanId}`;

  const rawLang = (options.subLang ?? DEFAULT_SUB_LANG).trim().toLowerCase();
  const subLang = SUB_LANG_RE.test(rawLang) ? rawLang : DEFAULT_SUB_LANG;

  const rawSubOs = (options.subOs ?? DEFAULT_SUB_OS).trim();
  const subOs = rawSubOs === '0' || rawSubOs === '1' ? rawSubOs : DEFAULT_SUB_OS;

  const rawServers = (options.servers ?? DEFAULT_SERVERS).trim();
  const servers = SERVERS_LIST_RE.test(rawServers) ? rawServers : DEFAULT_SERVERS;

  const rawRightClick = (options.rightClick ?? DEFAULT_RIGHT_CLICK).trim();
  const rightClick =
    rawRightClick === '0' || rawRightClick === '1' ? rawRightClick : DEFAULT_RIGHT_CLICK;

  const titleParam =
    options.title === '0' || options.title === '1' ? `&title=${options.title}` : '';
  const resumeParam =
    options.resume === '0' || options.resume === '1' ? `&resume=${options.resume}` : '';
  const nextParam =
    options.next === '0' || options.next === '1' ? `&next=${options.next}` : '';
  const autonextParam =
    options.autonext === '0' || options.autonext === '1' ? `&autonext=${options.autonext}` : '';
  const episodesParam =
    options.episodes === '0' || options.episodes === '1' ? `&episodes=${options.episodes}` : '';

  return `${BINGEAPI_ORIGIN}${basePath}?sub_lang=${subLang}&sub_os=${subOs}&servers=${servers}&right_click=${rightClick}${titleParam}${resumeParam}${nextParam}${autonextParam}${episodesParam}`;
}

export function getEmbedTargetForItem(
  item: MediaItem
): { mediaType: MediaType; id: string } | null {
  const parsedTmdb = parseTmdbEntityId(item.id);
  if (parsedTmdb) {
    return { mediaType: parsedTmdb.mediaType, id: parsedTmdb.numericId };
  }

  const entityId = item.sourceAttribution?.entityId?.trim();
  if (
    item.sourceAttribution?.provider === 'tmdb' &&
    entityId &&
    NUMERIC_ID_RE.test(entityId)
  ) {
    return { mediaType: item.type, id: entityId };
  }

  return null;
}

export function getAvailableSeasons(item: MediaItem): SeasonSummary[] {
  if (item.seasonList && item.seasonList.length > 0) {
    return item.seasonList;
  }

  const seasonCount =
    typeof item.seasons === 'number' && item.seasons >= 1 ? Math.floor(item.seasons) : 1;

  const fallbackEpisodeCount =
    seasonCount === 1 && typeof item.episodes === 'number' && item.episodes >= 1
      ? Math.min(Math.floor(item.episodes), 200)
      : 12;

  return Array.from({ length: seasonCount }, (_, idx) => ({
    seasonNumber: idx + 1,
    name: `Season ${idx + 1}`,
    episodeCount: fallbackEpisodeCount,
  }));
}

export function getEpisodeCountForSeason(
  seasons: SeasonSummary[],
  seasonNumber: number
): number {
  const match = seasons.find((s) => s.seasonNumber === seasonNumber);
  return match ? Math.max(1, Math.min(match.episodeCount, 200)) : 12;
}

export function getAdjacentEpisode(
  seasons: SeasonSummary[],
  currentSeason: number,
  currentEpisode: number,
  direction: 'prev' | 'next'
): { season: number; episode: number } | null {
  if (seasons.length === 0) return null;

  const idx = seasons.findIndex((s) => s.seasonNumber === currentSeason);
  if (idx === -1) return null;

  const season = seasons[idx];
  const episodeCount = getEpisodeCountForSeason(seasons, season.seasonNumber);

  if (direction === 'next') {
    if (currentEpisode < episodeCount) {
      return { season: currentSeason, episode: currentEpisode + 1 };
    }
    if (idx < seasons.length - 1) {
      return { season: seasons[idx + 1].seasonNumber, episode: 1 };
    }
    return null;
  }

  if (currentEpisode > 1) {
    return { season: currentSeason, episode: currentEpisode - 1 };
  }
  if (idx > 0) {
    const prevSeason = seasons[idx - 1];
    return {
      season: prevSeason.seasonNumber,
      episode: getEpisodeCountForSeason(seasons, prevSeason.seasonNumber),
    };
  }
  return null;
}
