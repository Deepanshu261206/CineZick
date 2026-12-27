import type {
  CatalogPayload,
  CatalogProviderInfo,
  MediaItem,
  SearchPayload,
  SeasonEpisodesPayload,
  TrendingSourceInfo,
} from '../../src/types/media.ts';
import {
  normalizeTmdbList,
  normalizeTmdbRecord,
  normalizeTmdbSeason,
  parseTmdbEntityId,
  type TmdbMediaRecord,
  type TmdbSeasonResponse,
} from '../../src/utils/tmdbNormalize.ts';
import { deduplicateMediaItems } from '../../src/utils/mediaUtils.ts';
import { MemoryTtlCache } from './cache.ts';
import type { ServerMetadataProvider } from './types.ts';

const TMDB_API_BASE = 'https://api.themoviedb.org/3';
const CATALOG_TTL_MS = 25 * 60 * 1000; // 25 minutes
const DETAIL_TTL_MS = 60 * 60 * 1000; // 1 hour
const SEARCH_TTL_MS = 10 * 60 * 1000; // 10 minutes
const FETCH_TIMEOUT_MS = 12_000;

interface TmdbListResponse {
  results?: TmdbMediaRecord[];
}

export function hasTmdbCredentials(): boolean {
  const bearer = process.env.TMDB_READ_ACCESS_TOKEN?.trim();
  const apiKey = process.env.TMDB_API_KEY?.trim();
  return Boolean(bearer || apiKey);
}

/**
 * Server-side TMDB metadata provider.
 * Keeps TMDB_READ_ACCESS_TOKEN / TMDB_API_KEY strictly on the server — never exposed to the browser.
 */
export class TmdbMetadataProvider implements ServerMetadataProvider {
  readonly info: CatalogProviderInfo = {
    id: 'tmdb',
    name: 'TMDB',
    licenseName: 'TMDB API Terms',
    licenseUrl: 'https://www.themoviedb.org/api-terms-of-use',
    imagePolicy: 'Official TMDB poster and backdrop CDN (requires TMDB attribution)',
  };

  private readonly catalogCache = new MemoryTtlCache<{
    items: MediaItem[];
    trendingInfo: TrendingSourceInfo;
  }>(CATALOG_TTL_MS, 2);
  private readonly detailCache = new MemoryTtlCache<MediaItem>(DETAIL_TTL_MS, 200);
  private readonly seasonCache = new MemoryTtlCache<SeasonEpisodesPayload>(DETAIL_TTL_MS, 250);
  private readonly searchCache = new MemoryTtlCache<MediaItem[]>(SEARCH_TTL_MS, 100);
  private catalogInFlight: Promise<CatalogPayload> | null = null;

  private async fetchTmdbJson<T>(endpoint: string, params: Record<string, string> = {}): Promise<T> {
    const bearer = process.env.TMDB_READ_ACCESS_TOKEN?.trim();
    const apiKey = process.env.TMDB_API_KEY?.trim();

    if (!bearer && !apiKey) {
      throw new Error('TMDB credentials are not configured on the server.');
    }

    const searchParams = new URLSearchParams({
      language: 'en-US',
      include_adult: 'false',
      ...params,
    });

    const headers: Record<string, string> = {
      Accept: 'application/json',
    };

    if (bearer) {
      headers.Authorization = `Bearer ${bearer}`;
    } else if (apiKey) {
      searchParams.set('api_key', apiKey);
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    try {
      const url = `${TMDB_API_BASE}${endpoint}?${searchParams.toString()}`;
      const response = await fetch(url, {
        method: 'GET',
        headers,
        signal: controller.signal,
      });

      if (!response.ok) {
        if (response.status === 401) {
          throw new Error('TMDB rejected the API credentials. Verify your key in AI Studio Secrets.');
        }
        throw new Error(`TMDB returned HTTP ${response.status}.`);
      }

      return (await response.json()) as T;
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        throw new Error('TMDB request timed out.');
      }
      if (error instanceof Error) {
        throw error;
      }
      throw new Error('Unable to reach TMDB right now.');
    } finally {
      clearTimeout(timeout);
    }
  }

  async getCatalog(options?: { forceRefresh?: boolean }): Promise<CatalogPayload> {
    if (!options?.forceRefresh) {
      const fresh = this.catalogCache.getFresh('default');
      if (fresh) {
        return {
          items: fresh.value.items,
          provider: this.info,
          trendingInfo: fresh.value.trendingInfo,
          fetchedAt: fresh.fetchedAt,
          fromCache: true,
        };
      }
    }

    if (this.catalogInFlight) {
      return this.catalogInFlight;
    }

    this.catalogInFlight = this.fetchFreshCatalog()
      .catch((error) => {
        const stale = this.catalogCache.getStale('default');
        if (stale) {
          return {
            items: stale.value.items,
            provider: this.info,
            trendingInfo: stale.value.trendingInfo,
            fetchedAt: stale.fetchedAt,
            fromCache: true,
            stale: true,
          };
        }
        throw error;
      })
      .finally(() => {
        this.catalogInFlight = null;
      });

    return this.catalogInFlight;
  }

  private async fetchFreshCatalog(): Promise<CatalogPayload> {
    const todayIso = new Date().toISOString().slice(0, 10);

    const [
      trendingRes,
      popularMoviesRes,
      topMoviesRes,
      popularTvRes,
      actionRes,
      thrillerRes,
      horrorRes,
      romanceRes,
      nowPlayingRes,
    ] = await Promise.allSettled([
      this.fetchTmdbJson<TmdbListResponse>('/trending/all/day'),
      this.fetchTmdbJson<TmdbListResponse>('/movie/popular'),
      this.fetchTmdbJson<TmdbListResponse>('/movie/top_rated'),
      this.fetchTmdbJson<TmdbListResponse>('/tv/popular'),
      this.fetchTmdbJson<TmdbListResponse>('/discover/movie', {
        with_genres: '28',
        sort_by: 'popularity.desc',
      }),
      this.fetchTmdbJson<TmdbListResponse>('/discover/movie', {
        with_genres: '53',
        sort_by: 'popularity.desc',
      }),
      this.fetchTmdbJson<TmdbListResponse>('/discover/movie', {
        with_genres: '27',
        sort_by: 'popularity.desc',
      }),
      this.fetchTmdbJson<TmdbListResponse>('/discover/movie', {
        with_genres: '10749',
        sort_by: 'popularity.desc',
      }),
      this.fetchTmdbJson<TmdbListResponse>('/movie/now_playing'),
    ]);

    const extract = (result: PromiseSettledResult<TmdbListResponse>): TmdbMediaRecord[] =>
      result.status === 'fulfilled' && Array.isArray(result.value.results) ? result.value.results : [];

    const trendingItems = normalizeTmdbList(extract(trendingRes), 'movie', {
      assignTrendingRanks: true,
      trendingDate: todayIso,
    }).slice(0, 16);

    const popularMovies = normalizeTmdbList(extract(popularMoviesRes), 'movie');
    const topMovies = normalizeTmdbList(extract(topMoviesRes), 'movie').map((item, idx) => ({
      ...item,
      topTenRank: idx < 10 ? idx + 1 : undefined,
    }));
    const popularTv = normalizeTmdbList(extract(popularTvRes), 'tv');
    const actionMovies = normalizeTmdbList(extract(actionRes), 'movie');
    const thrillerMovies = normalizeTmdbList(extract(thrillerRes), 'movie');
    const horrorMovies = normalizeTmdbList(extract(horrorRes), 'movie');
    const romanceMovies = normalizeTmdbList(extract(romanceRes), 'movie');
    const nowPlaying = normalizeTmdbList(extract(nowPlayingRes), 'movie');

    const merged = deduplicateMediaItems([
      ...trendingItems,
      ...popularMovies,
      ...topMovies,
      ...popularTv,
      ...actionMovies,
      ...thrillerMovies,
      ...horrorMovies,
      ...romanceMovies,
      ...nowPlaying,
    ]).sort((a, b) => b.popularityScore - a.popularityScore);

    if (merged.length === 0) {
      throw new Error('Unable to retrieve catalog data from TMDB. Verify your API key in Secrets.');
    }

    const trendingInfo: TrendingSourceInfo = {
      id: 'tmdb-daily',
      name: 'TMDB Daily Trending',
      licenseName: 'TMDB API Terms',
      licenseUrl: 'https://www.themoviedb.org/api-terms-of-use',
      asOfDate: todayIso,
      available: trendingItems.length >= 6,
    };

    const fetchedAt = this.catalogCache.set('default', { items: merged, trendingInfo });
    return {
      items: merged,
      provider: this.info,
      trendingInfo,
      fetchedAt,
      fromCache: false,
    };
  }

  async getTitleById(id: string): Promise<MediaItem | null> {
    const parsed = parseTmdbEntityId(id);
    if (!parsed) return null;

    const normalizedKey = `tmdb-${parsed.mediaType}-${parsed.numericId}`;
    const fresh = this.detailCache.getFresh(normalizedKey);
    if (fresh) {
      return fresh.value;
    }

    const catalogHit = this.catalogCache
      .getStale('default')
      ?.value.items.find((item) => item.id === normalizedKey);

    try {
      const data = await this.fetchTmdbJson<TmdbMediaRecord>(
        `/${parsed.mediaType}/${parsed.numericId}`,
        { append_to_response: 'credits' }
      );
      const enriched = normalizeTmdbRecord(data, parsed.mediaType, {
        trendingRank: catalogHit?.trendingRank,
        trendingDate: catalogHit?.trendingDate,
        isEnriched: true,
      });

      if (!enriched) {
        return catalogHit ?? null;
      }

      const merged: MediaItem = {
        ...catalogHit,
        ...enriched,
        topTenRank: catalogHit?.topTenRank,
        trendingRank: catalogHit?.trendingRank,
        trendingDate: catalogHit?.trendingDate,
        trendingSource: catalogHit?.trendingSource,
      };
      this.detailCache.set(normalizedKey, merged);
      return merged;
    } catch {
      return catalogHit ?? null;
    }
  }

  async getSeasonEpisodes(id: string, seasonNumber: number): Promise<SeasonEpisodesPayload | null> {
    const parsed = parseTmdbEntityId(id);
    if (!parsed || parsed.mediaType !== 'tv') return null;
    if (!Number.isInteger(seasonNumber) || seasonNumber < 1 || seasonNumber > 200) return null;

    const normalizedKey = `tmdb-tv-${parsed.numericId}`;
    const cacheKey = `${normalizedKey}-s${seasonNumber}`;
    const fresh = this.seasonCache.getFresh(cacheKey);
    if (fresh) {
      return fresh.value;
    }

    const data = await this.fetchTmdbJson<TmdbSeasonResponse>(
      `/tv/${parsed.numericId}/season/${seasonNumber}`
    );
    const normalized = normalizeTmdbSeason(data, normalizedKey, seasonNumber);
    this.seasonCache.set(cacheKey, normalized);
    return normalized;
  }

  async searchTitles(query: string): Promise<SearchPayload> {
    const trimmed = query.trim().slice(0, 80);
    const cacheKey = trimmed.toLowerCase();

    if (!trimmed || trimmed.length < 2) {
      return {
        query: trimmed,
        items: [],
        provider: this.info,
        fetchedAt: new Date().toISOString(),
        fromCache: true,
      };
    }

    const fresh = this.searchCache.getFresh(cacheKey);
    if (fresh) {
      return {
        query: trimmed,
        items: fresh.value,
        provider: this.info,
        fetchedAt: fresh.fetchedAt,
        fromCache: true,
      };
    }

    const data = await this.fetchTmdbJson<TmdbListResponse>('/search/multi', {
      query: trimmed,
    });

    const items = normalizeTmdbList(data.results ?? [], 'movie').slice(0, 18);
    const fetchedAt = this.searchCache.set(cacheKey, items);

    return {
      query: trimmed,
      items,
      provider: this.info,
      fetchedAt,
      fromCache: false,
    };
  }
}
