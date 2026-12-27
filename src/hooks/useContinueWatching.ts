import { useCallback, useEffect, useState } from 'react';
import type { MediaItem } from '../types/media';
import {
  CONTINUE_WATCHING_STORAGE_KEY,
  createContinueWatchingEntry,
  parseContinueWatching,
  removeContinueWatching,
  upsertContinueWatching,
  type ContinueWatchingEntry,
  type WatchProgressInput,
} from '../utils/continueWatching';

function loadInitialEntries(): ContinueWatchingEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    return parseContinueWatching(window.localStorage.getItem(CONTINUE_WATCHING_STORAGE_KEY));
  } catch {
    return [];
  }
}

function saveEntries(entries: ContinueWatchingEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    if (entries.length === 0) {
      window.localStorage.removeItem(CONTINUE_WATCHING_STORAGE_KEY);
    } else {
      window.localStorage.setItem(CONTINUE_WATCHING_STORAGE_KEY, JSON.stringify(entries));
    }
  } catch {
    // Ignore storage quota or restricted-frame errors
  }
}

export function useContinueWatching() {
  const [entries, setEntries] = useState<ContinueWatchingEntry[]>(loadInitialEntries);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === CONTINUE_WATCHING_STORAGE_KEY) {
        setEntries(parseContinueWatching(event.newValue));
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const recordWatched = useCallback((item: MediaItem, progress: WatchProgressInput = {}) => {
    setEntries((prev) => {
      const next = upsertContinueWatching(prev, createContinueWatchingEntry(item, progress));
      saveEntries(next);
      return next;
    });
  }, []);

  const updateEpisodeName = useCallback(
    (showId: string, season: number, episode: number, episodeName: string) => {
      const trimmed = episodeName.trim();
      if (!trimmed) return;
      setEntries((prev) => {
        const idx = prev.findIndex(
          (entry) =>
            entry.id === showId &&
            entry.type === 'tv' &&
            entry.season === season &&
            entry.episode === episode
        );
        if (idx === -1 || prev[idx].episodeName === trimmed) return prev;
        const next = prev.map((entry, i) =>
          i === idx ? { ...entry, episodeName: trimmed.slice(0, 140) } : entry
        );
        saveEntries(next);
        return next;
      });
    },
    []
  );

  const removeEntry = useCallback((id: string) => {
    setEntries((prev) => {
      const next = removeContinueWatching(prev, id);
      saveEntries(next);
      return next;
    });
  }, []);

  const clearAll = useCallback(() => {
    setEntries([]);
    saveEntries([]);
  }, []);

  return {
    entries,
    recordWatched,
    updateEpisodeName,
    removeEntry,
    clearAll,
  };
}
