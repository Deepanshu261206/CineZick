import { useCallback, useEffect, useState } from 'react';
import {
  WATCHED_EPISODES_STORAGE_KEY,
  episodeKey,
  getSeasonWatchedCount,
  getShowWatchedCount,
  markEpisodeWatched,
  parseWatchedEpisodes,
  toggleEpisodeWatched,
  type WatchedEpisodesMap,
} from '../utils/watchedEpisodes';

const WATCHED_SYNC_EVENT = 'cinezick:watched-episodes-updated';

function readInitial(): WatchedEpisodesMap {
  if (typeof window === 'undefined') return {};
  try {
    return parseWatchedEpisodes(window.localStorage.getItem(WATCHED_EPISODES_STORAGE_KEY));
  } catch {
    return {};
  }
}

function persist(map: WatchedEpisodesMap): void {
  if (typeof window === 'undefined') return;
  try {
    if (Object.keys(map).length === 0) {
      window.localStorage.removeItem(WATCHED_EPISODES_STORAGE_KEY);
    } else {
      window.localStorage.setItem(WATCHED_EPISODES_STORAGE_KEY, JSON.stringify(map));
    }
    queueMicrotask(() => {
      window.dispatchEvent(new CustomEvent(WATCHED_SYNC_EVENT));
    });
  } catch {
    // Ignore storage quota or restricted-frame errors
  }
}

export function useWatchedEpisodes() {
  const [watchedMap, setWatchedMap] = useState<WatchedEpisodesMap>(readInitial);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === WATCHED_EPISODES_STORAGE_KEY) {
        setWatchedMap(parseWatchedEpisodes(event.newValue));
      }
    };
    const onSync = () => {
      setWatchedMap(readInitial());
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener(WATCHED_SYNC_EVENT, onSync);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(WATCHED_SYNC_EVENT, onSync);
    };
  }, []);

  const toggleWatched = useCallback((showId: string, season: number, episode: number) => {
    const current = readInitial();
    const next = toggleEpisodeWatched(current, showId, season, episode);
    persist(next);
    setWatchedMap(next);
  }, []);

  const markWatched = useCallback((showId: string, season: number, episode: number) => {
    const current = readInitial();
    const next = markEpisodeWatched(current, showId, season, episode);
    if (next === current) return;
    persist(next);
    setWatchedMap(next);
  }, []);

  const isWatched = useCallback(
    (showId: string, season: number, episode: number): boolean => {
      const list = watchedMap[showId];
      if (!list) return false;
      return list.includes(episodeKey(season, episode));
    },
    [watchedMap]
  );

  const getSeasonCount = useCallback(
    (showId: string, season: number): number => getSeasonWatchedCount(watchedMap, showId, season),
    [watchedMap]
  );

  const getShowCount = useCallback(
    (showId: string): number => getShowWatchedCount(watchedMap, showId),
    [watchedMap]
  );

  return {
    watchedMap,
    toggleWatched,
    markWatched,
    isWatched,
    getSeasonCount,
    getShowCount,
  };
}
