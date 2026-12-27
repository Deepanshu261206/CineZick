import { useCallback, useEffect, useState } from 'react';
import { catalogService, DEFAULT_PROVIDER_INFO } from '../services/catalogService';
import type { CatalogProviderInfo, MediaItem } from '../types/media';

export type CatalogStatus = 'loading' | 'ready' | 'error';

export function useCatalog() {
  const [items, setItems] = useState<MediaItem[]>([]);
  const [provider, setProvider] = useState<CatalogProviderInfo>(DEFAULT_PROVIDER_INFO);
  const [status, setStatus] = useState<CatalogStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [fetchedAt, setFetchedAt] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const loadCatalog = useCallback(async (forceRefresh = false) => {
    setError(null);
    if (forceRefresh) {
      setIsRefreshing(true);
    } else {
      setStatus((prev) => (prev === 'ready' ? 'ready' : 'loading'));
    }

    try {
      const payload = await catalogService.getCatalog({ forceRefresh });
      setItems(payload.items);
      setProvider(payload.provider);
      setFetchedAt(payload.fetchedAt);
      setStatus('ready');
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to load movie and TV metadata from TMDB.';
      setError(message);
      setStatus((prev) => (prev === 'ready' ? 'ready' : 'error'));
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog(false);
  }, [loadCatalog]);

  const mergeEnrichedItem = useCallback((enriched: MediaItem) => {
    setItems((prev) =>
      prev.some((entry) => entry.id === enriched.id)
        ? prev.map((entry) => (entry.id === enriched.id ? enriched : entry))
        : [...prev, enriched]
    );
  }, []);

  return {
    items,
    provider,
    status,
    error,
    fetchedAt,
    isRefreshing,
    retry: () => loadCatalog(true),
    mergeEnrichedItem,
  };
}
