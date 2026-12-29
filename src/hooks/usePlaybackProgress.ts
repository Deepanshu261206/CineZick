import { useCallback, useEffect, useState } from 'react';
import {
  PLAYBACK_PROGRESS_EVENT,
  PLAYBACK_PROGRESS_STORAGE_KEY,
  parsePlaybackProgress,
  playbackKey,
  upsertPlaybackProgress,
  type PlaybackProgressMap,
  type PlaybackProgressRecord,
} from '../utils/playbackProgress';

function readStoredMap(): PlaybackProgressMap {
  if (typeof window === 'undefined') return {};
  try {
    return parsePlaybackProgress(window.localStorage.getItem(PLAYBACK_PROGRESS_STORAGE_KEY));
  } catch {
    return {};
  }
}

function writeStoredMap(map: PlaybackProgressMap): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PLAYBACK_PROGRESS_STORAGE_KEY, JSON.stringify(map));
    queueMicrotask(() => {
      window.dispatchEvent(new CustomEvent(PLAYBACK_PROGRESS_EVENT));
    });
  } catch {
    // Ignore quota or privacy-mode storage errors
  }
}

export function usePlaybackProgress() {
  const [progressMap, setProgressMap] = useState<PlaybackProgressMap>(readStoredMap);

  useEffect(() => {
    const sync = () => setProgressMap(readStoredMap());
    const onStorage = (event: StorageEvent) => {
      if (!event.key || event.key === PLAYBACK_PROGRESS_STORAGE_KEY) {
        sync();
      }
    };
    window.addEventListener(PLAYBACK_PROGRESS_EVENT, sync);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(PLAYBACK_PROGRESS_EVENT, sync);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const saveProgress = useCallback(
    (
      itemId: string,
      update: {
        season?: number;
        episode?: number;
        currentTime: number;
        duration: number;
        completed?: boolean;
      }
    ) => {
      const key = playbackKey(itemId, update.season, update.episode);
      const current = readStoredMap();
      const next = upsertPlaybackProgress(current, key, {
        currentTime: update.currentTime,
        duration: update.duration,
        completed: update.completed,
      });
      if (next === current) return;
      writeStoredMap(next);
      setProgressMap(next);
    },
    []
  );

  const getRecord = useCallback(
    (itemId: string, season?: number, episode?: number): PlaybackProgressRecord | null => {
      const key = playbackKey(itemId, season, episode);
      return progressMap[key] ?? null;
    },
    [progressMap]
  );

  return {
    progressMap,
    saveProgress,
    getRecord,
  };
}
