import type {
  CatalogPayload,
  CatalogProviderInfo,
  MediaCatalogProvider,
  MediaItem,
  SearchPayload,
  SeasonEpisodesPayload,
} from '../types/media';

const API_BASE = (import.meta.env.VITE_METADATA_API_BASE_URL || '/api/metadata').replace(/\/$/, '');
const LEGACY_CACHE_KEYS = ['cinemora_wikidata_catalog_v1', 'cinemora_wikidata_catalog_v2'];
const CLIENT_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes (in-memory only)
const REQUEST_TIMEOUT_MS = 25_000;

interface StoredCacheEntry<T> {
  data: T;
  storedAt: number;
}

const memoryCatalog = {
  entry: null as StoredCacheEntry<CatalogPayload> | null,
};
const memoryDetails = new Map<string, StoredCacheEntry<MediaItem>>();
const memorySeasons = new Map<string, StoredCacheEntry<SeasonEpisodesPayload>>();
const memorySearches = new Map<string, StoredCacheEntry<SearchPayload>>();

function purgeLegacyBrowserCaches(): void {
  if (typeof window === 'undefined') return;
  try {
    for (const key of LEGACY_CACHE_KEYS) {
      window.sessionStorage.removeItem(key);
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage access errors in restricted frames
  }
}

async function fetchApiJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const onExternalAbort = () => controller.abort();
  signal?.addEventListener('abort', onExternalAbort, { once: true });

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    const body = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
    if (!response.ok) {
      throw new Error(body?.error || `Metadata service returned status ${response.status}.`);
    }
    if (!body) {
      throw new Error('Metadata service returned an empty response.');
    }
    return body;
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new Error('Metadata request timed out. Please try again.');
    }
    throw error;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', onExternalAbort);
  }
}

export const DEFAULT_PROVIDER_INFO: CatalogProviderInfo = {
  id: 'tmdb',
  name: 'TMDB',
  licenseName: 'TMDB API Terms',
  licenseUrl: 'https://www.themoviedb.org/api-terms-of-use',
  imagePolicy: 'Official TMDB poster and backdrop CDN proxied via CineZick server',
};

/**
 * Reusable HTTP metadata provider client communicating with /api/metadata/*.
 * Always uses in-memory caching only so reloads immediately reflect server updates.
 */
class ApiCatalogProvider implements MediaCatalogProvider {
  async getCatalog(options?: { forceRefresh?: boolean }): Promise<CatalogPayload> {
    purgeLegacyBrowserCaches();

    if (!options?.forceRefresh) {
      if (memoryCatalog.entry && Date.now() - memoryCatalog.entry.storedAt < CLIENT_CACHE_TTL_MS) {
        return { ...memoryCatalog.entry.data, fromCache: true };
      }
    }

    const query = options?.forceRefresh ? '?refresh=1' : '';
    const payload = await fetchApiJson<CatalogPayload>(`${API_BASE}/catalog${query}`);
    memoryCatalog.entry = { data: payload, storedAt: Date.now() };
    return payload;
  }

  async getTitleById(id: string): Promise<MediaItem | null> {
    const normalized = id.trim().toLowerCase();
    const cached = memoryDetails.get(normalized);
    if (cached && Date.now() - cached.storedAt < CLIENT_CACHE_TTL_MS) {
      return cached.data;
    }

    try {
      const response = await fetchApiJson<{ item: MediaItem }>(
        `${API_BASE}/title/${encodeURIComponent(normalized)}`
      );
      if (response.item) {
        memoryDetails.set(normalized, { data: response.item, storedAt: Date.now() });
        return response.item;
      }
      return null;
    } catch {
      return null;
    }
  }

  async getSeasonEpisodes(
    showId: string,
    seasonNumber: number,
    signal?: AbortSignal
  ): Promise<SeasonEpisodesPayload | null> {
    const normalized = showId.trim().toLowerCase();
    const safeSeason = Math.floor(seasonNumber);
    if (!/^tmdb-tv-\d{1,12}$/.test(normalized) || !Number.isInteger(safeSeason) || safeSeason < 1) {
      return null;
    }

    const cacheKey = `${normalized}-s${safeSeason}`;
    const cached = memorySeasons.get(cacheKey);
    if (cached && Date.now() - cached.storedAt < CLIENT_CACHE_TTL_MS) {
      return cached.data;
    }

    try {
      const response = await fetchApiJson<{ season: SeasonEpisodesPayload }>(
        `${API_BASE}/tv/${encodeURIComponent(normalized)}/season/${safeSeason}`,
        signal
      );
      if (response.season) {
        memorySeasons.set(cacheKey, { data: response.season, storedAt: Date.now() });
        return response.season;
      }
      return null;
    } catch {
      return null;
    }
  }

  async searchTitles(query: string, signal?: AbortSignal): Promise<SearchPayload> {
    const trimmed = query.trim();
    const cacheKey = trimmed.toLowerCase();
    if (!trimmed) {
      return {
        query: '',
        items: [],
        provider: DEFAULT_PROVIDER_INFO,
        fetchedAt: new Date().toISOString(),
        fromCache: true,
      };
    }

    const cached = memorySearches.get(cacheKey);
    if (cached && Date.now() - cached.storedAt < CLIENT_CACHE_TTL_MS) {
      return { ...cached.data, fromCache: true };
    }

    const payload = await fetchApiJson<SearchPayload>(
      `${API_BASE}/search?q=${encodeURIComponent(trimmed)}`,
      signal
    );
    memorySearches.set(cacheKey, { data: payload, storedAt: Date.now() });
    return payload;
  }
}

export const catalogService = new ApiCatalogProvider();
