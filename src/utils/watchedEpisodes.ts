export const WATCHED_EPISODES_STORAGE_KEY = 'cinezick_watched_episodes_v1';

const MAX_SHOWS = 200;
const MAX_EPISODES_PER_SHOW = 2000;
const EPISODE_KEY_RE = /^S(\d{1,3})E(\d{1,4})$/;

export type WatchedEpisodesMap = Record<string, string[]>;

export function episodeKey(season: number, episode: number): string {
  return `S${Math.max(1, Math.floor(season))}E${Math.max(1, Math.floor(episode))}`;
}

export function isValidEpisodeKey(key: string): boolean {
  return EPISODE_KEY_RE.test(key);
}

export function parseWatchedEpisodes(raw: string | null): WatchedEpisodesMap {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: WatchedEpisodesMap = {};
    let showCount = 0;

    for (const [showId, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (showCount >= MAX_SHOWS) break;
      if (!showId || showId.length > 64 || !Array.isArray(value)) continue;
      const validSet = new Set<string>();
      for (const entry of value) {
        if (validSet.size >= MAX_EPISODES_PER_SHOW) break;
        if (typeof entry === 'string' && isValidEpisodeKey(entry)) {
          validSet.add(entry);
        }
      }
      if (validSet.size > 0) {
        out[showId] = Array.from(validSet).sort();
        showCount += 1;
      }
    }

    return out;
  } catch {
    return {};
  }
}

export function toggleEpisodeWatched(
  map: WatchedEpisodesMap,
  showId: string,
  season: number,
  episode: number
): WatchedEpisodesMap {
  const key = episodeKey(season, episode);
  const current = new Set(map[showId] ?? []);
  if (current.has(key)) {
    current.delete(key);
  } else if (current.size < MAX_EPISODES_PER_SHOW) {
    current.add(key);
  }

  const next: WatchedEpisodesMap = { ...map };
  if (current.size === 0) {
    delete next[showId];
  } else {
    next[showId] = Array.from(current).sort();
  }
  return next;
}

export function markEpisodeWatched(
  map: WatchedEpisodesMap,
  showId: string,
  season: number,
  episode: number
): WatchedEpisodesMap {
  const key = episodeKey(season, episode);
  const existing = map[showId];
  if (existing && existing.includes(key)) {
    return map;
  }
  const current = new Set(existing ?? []);
  if (current.size < MAX_EPISODES_PER_SHOW) {
    current.add(key);
  }
  return {
    ...map,
    [showId]: Array.from(current).sort(),
  };
}

export function getSeasonWatchedCount(
  map: WatchedEpisodesMap,
  showId: string,
  season: number
): number {
  const list = map[showId];
  if (!list || list.length === 0) return 0;
  const prefix = `S${Math.max(1, Math.floor(season))}E`;
  let count = 0;
  for (const key of list) {
    if (key.startsWith(prefix)) count += 1;
  }
  return count;
}

export function getShowWatchedCount(map: WatchedEpisodesMap, showId: string): number {
  return map[showId]?.length ?? 0;
}

export function getSeasonWatchedSet(
  map: WatchedEpisodesMap,
  showId: string
): Set<string> {
  return new Set(map[showId] ?? []);
}
