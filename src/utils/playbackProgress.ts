export const PLAYBACK_PROGRESS_STORAGE_KEY = 'cinezick_playback_progress_v1';
export const PLAYBACK_PROGRESS_EVENT = 'cinezick:playback-progress-updated';
export const MAX_PLAYBACK_RECORDS = 400;
export const COMPLETED_THRESHOLD_RATIO = 0.9;

export interface PlaybackProgressRecord {
  currentTime: number;
  duration: number;
  updatedAt: number;
  completed?: boolean;
}

export type PlaybackProgressMap = Record<string, PlaybackProgressRecord>;

export interface BingeapiParsedMessage {
  type: 'time' | 'duration' | 'pause' | 'ended' | 'episode' | 'next_episode' | 'serverchange';
  currentTime?: number;
  duration?: number;
  season?: number;
  episode?: number;
  isSeek?: boolean;
}

export function playbackKey(itemId: string, season?: number, episode?: number): string {
  const cleanId = itemId.trim();
  if (
    typeof season === 'number' &&
    Number.isFinite(season) &&
    season >= 1 &&
    typeof episode === 'number' &&
    Number.isFinite(episode) &&
    episode >= 1
  ) {
    return `${cleanId}:S${Math.floor(season)}E${Math.floor(episode)}`;
  }
  return cleanId;
}

function sanitizeSeconds(value: unknown): number | null {
  const numeric = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (typeof numeric !== 'number' || !Number.isFinite(numeric) || numeric < 0) return null;
  // Cap at 24 hours to reject garbage values
  if (numeric > 86400) return null;
  return numeric;
}

export function parsePlaybackProgress(raw: string | null): PlaybackProgressMap {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};

    const entries: [string, PlaybackProgressRecord][] = [];
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!key || key.length > 96 || !value || typeof value !== 'object') continue;
      const obj = value as Record<string, unknown>;
      const currentTime = sanitizeSeconds(obj.currentTime);
      const duration = sanitizeSeconds(obj.duration);
      const updatedAt =
        typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt) && obj.updatedAt > 0
          ? obj.updatedAt
          : 0;
      if (currentTime === null || duration === null || !updatedAt) continue;
      if (currentTime <= 0 && duration <= 0 && !obj.completed) continue;
      entries.push([
        key,
        {
          currentTime,
          duration,
          updatedAt,
          completed: obj.completed === true ? true : undefined,
        },
      ]);
    }

    entries.sort((a, b) => b[1].updatedAt - a[1].updatedAt);
    const trimmed: PlaybackProgressMap = {};
    for (const [key, record] of entries.slice(0, MAX_PLAYBACK_RECORDS)) {
      trimmed[key] = record;
    }
    return trimmed;
  } catch {
    return {};
  }
}

export function upsertPlaybackProgress(
  map: PlaybackProgressMap,
  key: string,
  update: { currentTime: number; duration: number; completed?: boolean },
  now: number = Date.now()
): PlaybackProgressMap {
  const existing = map[key];
  const cleanCurrent = sanitizeSeconds(update.currentTime) ?? existing?.currentTime ?? 0;
  const incomingDuration = sanitizeSeconds(update.duration) ?? 0;
  const cleanDuration = incomingDuration > 0 ? incomingDuration : (existing?.duration ?? 0);
  if (cleanCurrent <= 0 && cleanDuration <= 0 && !update.completed) return map;

  const isCompleted =
    update.completed === true ||
    (cleanDuration > 0 && cleanCurrent / cleanDuration >= COMPLETED_THRESHOLD_RATIO);

  const next: PlaybackProgressMap = {
    ...map,
    [key]: {
      currentTime: isCompleted && cleanDuration > 0 ? Math.max(cleanCurrent, cleanDuration) : cleanCurrent,
      duration: cleanDuration,
      updatedAt: now,
      completed: isCompleted ? true : undefined,
    },
  };

  const keys = Object.keys(next);
  if (keys.length <= MAX_PLAYBACK_RECORDS) return next;

  keys.sort((a, b) => next[b].updatedAt - next[a].updatedAt);
  const pruned: PlaybackProgressMap = {};
  for (const k of keys.slice(0, MAX_PLAYBACK_RECORDS)) {
    pruned[k] = next[k];
  }
  return pruned;
}

export function getPlaybackPercent(
  record?: PlaybackProgressRecord | null,
  fallbackDurationSeconds?: number
): number | null {
  if (!record) return null;
  if (record.completed) return 100;
  const effectiveDuration =
    record.duration > 0
      ? record.duration
      : fallbackDurationSeconds && fallbackDurationSeconds > 0
        ? fallbackDurationSeconds
        : 0;
  if (effectiveDuration <= 0 || record.currentTime <= 0) return null;
  return Math.max(2, Math.min(100, (record.currentTime / effectiveDuration) * 100));
}

export function formatShortDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  if (safe < 60) return `${safe}s`;
  const totalMinutes = Math.floor(safe / 60);
  if (totalMinutes < 60) return `${totalMinutes}m`;
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
}

export function formatShortRemaining(record: PlaybackProgressRecord): string {
  if (record.completed) return 'Watched';
  if (record.duration <= 0) return formatShortDuration(record.currentTime);
  const remaining = record.duration - record.currentTime;
  if (remaining <= 30) return 'Watched';
  return `${formatShortDuration(remaining)} left`;
}

export function formatElapsedOfTotal(record: PlaybackProgressRecord): string {
  if (record.completed) return 'Watched';
  if (record.duration <= 0) return formatShortDuration(record.currentTime);
  return `${formatShortDuration(record.currentTime)} / ${formatShortDuration(record.duration)}`;
}

function extractSeconds(
  sources: (Record<string, unknown> | null | undefined)[],
  keys: string[]
): number | null {
  for (const src of sources) {
    if (!src) continue;
    for (const k of keys) {
      const value = sanitizeSeconds(src[k]);
      if (value !== null) return value;
    }
  }
  return null;
}

const TIME_KEYS = [
  'currentTime',
  'current_time',
  'current',
  'time',
  'position',
  'seconds',
  'watched',
  'elapsed',
];

const DURATION_KEYS = [
  'duration',
  'total',
  'length',
  'totalDuration',
  'videoDuration',
  'total_duration',
  'video_duration',
];

/**
 * Safely parses `postMessage` events emitted by `bingeapi.st` / `bingeapi.com`.
 * Supports `{ origin: 'bingeapi_player', event, info }`, `{ source: 'bingeapi_player', event, info }`,
 * and — when `options.trustedFrame` is true (verified player iframe/origin) — common unwrapped
 * player formats such as `{ type: 'PLAYER_EVENT', data }`, `{ event: 'timeupdate', currentTime, duration }`,
 * or direct `{ currentTime, duration }` updates.
 */
export function parseBingeapiPlayerMessage(
  rawData: unknown,
  fallbackDurationSeconds?: number,
  options?: { trustedFrame?: boolean }
): BingeapiParsedMessage | null {
  let data: unknown = rawData;
  if (typeof rawData === 'string') {
    const trimmed = rawData.trim();
    if (!trimmed.startsWith('{')) return null;
    try {
      data = JSON.parse(trimmed) as unknown;
    } catch {
      return null;
    }
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;

  const payload = data as Record<string, unknown>;
  const tag = payload.origin ?? payload.source;
  const hasExplicitBingeTag = tag === 'bingeapi_player';
  const trustedFrame = options?.trustedFrame === true;

  if (!hasExplicitBingeTag) {
    if (!trustedFrame) return null;
    // Reject explicitly unrelated widgets even inside a trusted frame
    if (typeof tag === 'string' && tag.trim() !== '' && tag !== 'bingeapi_player') {
      return null;
    }
  }

  const nestedData =
    payload.data && typeof payload.data === 'object' && !Array.isArray(payload.data)
      ? (payload.data as Record<string, unknown>)
      : null;
  const nestedPayload =
    payload.payload && typeof payload.payload === 'object' && !Array.isArray(payload.payload)
      ? (payload.payload as Record<string, unknown>)
      : null;
  const nestedDetail =
    payload.detail && typeof payload.detail === 'object' && !Array.isArray(payload.detail)
      ? (payload.detail as Record<string, unknown>)
      : null;

  const info = payload.info;
  const infoObj =
    info && typeof info === 'object' && !Array.isArray(info)
      ? (info as Record<string, unknown>)
      : null;

  const objectsToScan = [infoObj, nestedData, nestedPayload, nestedDetail, payload];
  const fallbackDuration = sanitizeSeconds(fallbackDurationSeconds);

  const rawEventName =
    typeof payload.event === 'string'
      ? payload.event
      : typeof nestedData?.event === 'string'
        ? nestedData.event
        : typeof nestedPayload?.event === 'string'
          ? nestedPayload.event
          : typeof payload.type === 'string'
            ? payload.type
            : '';
  const eventName = rawEventName.trim().toLowerCase();

  const sanitizePositiveInt = (value: unknown): number | null => {
    const numeric = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
    if (typeof numeric !== 'number' || !Number.isFinite(numeric)) return null;
    const floored = Math.floor(numeric);
    if (floored < 1 || floored > 500) return null;
    return floored;
  };
  const extractInt = (keys: string[]): number | undefined => {
    for (const src of objectsToScan) {
      if (!src) continue;
      for (const k of keys) {
        const val = sanitizePositiveInt(src[k]);
        if (val !== null) return val;
      }
    }
    return undefined;
  };
  const extractFromStrings = (): { season?: number; episode?: number } => {
    const stringKeys = ['url', 'path', 'href', 'src', 'title', 'name', 'label'];
    for (const src of objectsToScan) {
      if (!src) continue;
      for (const k of stringKeys) {
        const raw = src[k];
        if (typeof raw !== 'string' || !raw.trim()) continue;
        const pathMatch = raw.match(/\/(?:embed\/)?tv\/\d+\/(\d{1,3})\/(\d{1,3})(?:[/?#]|$)/i);
        if (pathMatch) {
          const s = sanitizePositiveInt(pathMatch[1]);
          const e = sanitizePositiveInt(pathMatch[2]);
          if (s !== null && e !== null) return { season: s, episode: e };
        }
        const labelMatch = raw.match(/\bS(\d{1,3})\s*[\s·:x\-]*\s*E(\d{1,3})\b/i);
        if (labelMatch) {
          const s = sanitizePositiveInt(labelMatch[1]);
          const e = sanitizePositiveInt(labelMatch[2]);
          if (s !== null && e !== null) return { season: s, episode: e };
        }
      }
    }
    return {};
  };

  let season = extractInt(['season', 'seasonNumber', 'season_number', 'nextSeason', 'next_season']);
  let episode = extractInt(['episode', 'episodeNumber', 'episode_number', 'ep', 'nextEpisode', 'next_episode']);
  if (season === undefined && episode === undefined) {
    const fromStr = extractFromStrings();
    season = fromStr.season;
    episode = fromStr.episode;
  }
  const episodeMeta =
    season !== undefined || episode !== undefined ? { season, episode } : {};

  if (
    eventName === 'episode' ||
    eventName === 'episode_change' ||
    eventName === 'episodechange' ||
    eventName === 'episode_changed' ||
    eventName === 'ep_change' ||
    eventName === 'epchange' ||
    eventName === 'next_episode' ||
    eventName === 'nextepisode' ||
    eventName === 'next_ep' ||
    eventName === 'next' ||
    eventName === 'autonext' ||
    eventName === 'auto_next' ||
    eventName === 'upnext' ||
    eventName === 'up_next' ||
    eventName === 'change_episode' ||
    eventName === 'changeepisode' ||
    eventName === 'media_change'
  ) {
    if (episode !== undefined || season !== undefined) {
      return { type: 'episode', ...episodeMeta };
    }
    if (eventName !== 'episode') {
      return { type: 'next_episode' };
    }
    return null;
  }

  if (eventName === 'serverchange' || eventName === 'server_change' || eventName === 'server') {
    if (episode !== undefined || season !== undefined) {
      return { type: 'episode', ...episodeMeta };
    }
    return { type: 'serverchange' };
  }

  if (eventName === 'ended' || eventName === 'complete' || eventName === 'completed') {
    const dur =
      extractSeconds(objectsToScan, DURATION_KEYS) ??
      sanitizeSeconds(info) ??
      fallbackDuration ??
      undefined;
    return { type: 'ended', duration: dur, currentTime: dur, ...episodeMeta };
  }

  if (
    eventName === 'duration' ||
    eventName === 'loadedmetadata' ||
    eventName === 'ready' ||
    eventName === 'durationchange'
  ) {
    const dur = extractSeconds(objectsToScan, DURATION_KEYS) ?? sanitizeSeconds(info);
    if (dur === null || dur <= 0) {
      if (episode !== undefined || season !== undefined) {
        return { type: 'episode', ...episodeMeta };
      }
      return null;
    }
    return { type: 'duration', duration: dur, ...episodeMeta };
  }

  const isSeek =
    eventName === 'seek' || eventName === 'seeked' || eventName === 'seeking';
  if (
    eventName === 'time' ||
    eventName === 'timeupdate' ||
    eventName === 'progress' ||
    isSeek
  ) {
    const time = extractSeconds(objectsToScan, TIME_KEYS) ?? sanitizeSeconds(info);
    const dur = extractSeconds(objectsToScan, DURATION_KEYS) ?? fallbackDuration ?? undefined;
    if (time === null) {
      // Handle percentage-only progress payloads if duration is known
      const pct = extractSeconds(objectsToScan, ['percent', 'progress']);
      if (pct !== null && pct >= 0 && pct <= 100 && dur && dur > 0) {
        return {
          type: 'time',
          currentTime: (pct / 100) * dur,
          duration: dur,
          ...(isSeek ? { isSeek: true } : {}),
          ...episodeMeta,
        };
      }
      return null;
    }
    return {
      type: 'time',
      currentTime: time,
      duration: dur,
      ...(isSeek ? { isSeek: true } : {}),
      ...episodeMeta,
    };
  }

  if (eventName === 'pause' || eventName === 'paused') {
    const time =
      extractSeconds(objectsToScan, TIME_KEYS) ?? sanitizeSeconds(info) ?? undefined;
    const dur = extractSeconds(objectsToScan, DURATION_KEYS) ?? fallbackDuration ?? undefined;
    return { type: 'pause', currentTime: time, duration: dur, ...episodeMeta };
  }

  // Fallback for trusted frames sending direct `{ currentTime, duration }` or `{ season, episode }`
  if (trustedFrame && !hasExplicitBingeTag) {
    const time = extractSeconds(objectsToScan, TIME_KEYS);
    const dur = extractSeconds(objectsToScan, DURATION_KEYS) ?? fallbackDuration ?? undefined;
    if (time !== null && (dur !== undefined || time > 0)) {
      return { type: 'time', currentTime: time, duration: dur, ...episodeMeta };
    }
    if (episode !== undefined || season !== undefined) {
      return { type: 'episode', ...episodeMeta };
    }
  }

  if (eventName === 'play' && (episode !== undefined || season !== undefined)) {
    return { type: 'episode', ...episodeMeta };
  }

  return null;
}
