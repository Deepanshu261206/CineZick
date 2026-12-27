import type { ArtworkMotif, MediaItem, MediaType } from '../types/media.ts';

export const RECENT_SEARCHES_STORAGE_KEY = 'cinezick_recent_searches_v2';
export const MAX_RECENT_SEARCHES = 8;

const VALID_ENTITY_ID_RE = /^tmdb-(?:movie|tv)-\d{1,12}$/i;

const MOTIFS: ArtworkMotif[] = [
  'horizon',
  'aperture',
  'waves',
  'orbit',
  'corridor',
  'monolith',
  'prism',
  'ridge',
];

export interface RecentSearchItem {
  id: string;
  title: string;
  type: MediaType;
  releaseYear?: number;
  posterUrl?: string;
  backdropUrl?: string;
  addedAt: number;
}

function isSafeImageUrl(value: unknown): value is string {
  if (typeof value !== 'string' || !value.trim()) return false;
  const trimmed = value.trim();
  if (trimmed.startsWith('/api/metadata/image/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function hashSeed(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash % 997) + 1;
}

export function createRecentSearchItem(item: MediaItem, now: number = Date.now()): RecentSearchItem {
  return {
    id: item.id,
    title: item.title.trim(),
    type: item.type === 'tv' ? 'tv' : 'movie',
    ...(typeof item.releaseYear === 'number' && Number.isFinite(item.releaseYear)
      ? { releaseYear: Math.round(item.releaseYear) }
      : {}),
    ...(isSafeImageUrl(item.posterUrl) ? { posterUrl: item.posterUrl } : {}),
    ...(isSafeImageUrl(item.backdropUrl) ? { backdropUrl: item.backdropUrl } : {}),
    addedAt: Number.isFinite(now) ? now : Date.now(),
  };
}

export function addRecentSearchItem(
  existing: RecentSearchItem[],
  item: MediaItem,
  maxItems: number = MAX_RECENT_SEARCHES,
  now: number = Date.now()
): RecentSearchItem[] {
  if (!item?.id || !VALID_ENTITY_ID_RE.test(item.id) || !item.title?.trim()) {
    return existing;
  }

  const next = createRecentSearchItem(item, now);
  const filtered = existing.filter((entry) => entry.id !== next.id);
  return [next, ...filtered].slice(0, Math.max(1, maxItems));
}

export function removeRecentSearchItem(
  existing: RecentSearchItem[],
  id: string
): RecentSearchItem[] {
  return existing.filter((entry) => entry.id !== id);
}

export function parseRecentSearchItems(
  rawJson: string | null,
  maxItems: number = MAX_RECENT_SEARCHES
): RecentSearchItem[] {
  if (!rawJson) return [];
  try {
    const parsed: unknown = JSON.parse(rawJson);
    if (!Array.isArray(parsed)) return [];

    const byId = new Map<string, RecentSearchItem>();
    for (const raw of parsed) {
      if (!raw || typeof raw !== 'object') continue;
      const candidate = raw as Record<string, unknown>;
      const id = typeof candidate.id === 'string' ? candidate.id.trim() : '';
      const title = typeof candidate.title === 'string' ? candidate.title.trim() : '';
      const type = candidate.type === 'tv' ? 'tv' : candidate.type === 'movie' ? 'movie' : null;
      if (!VALID_ENTITY_ID_RE.test(id) || !title || !type) continue;

      const addedAt =
        typeof candidate.addedAt === 'number' && Number.isFinite(candidate.addedAt)
          ? candidate.addedAt
          : 0;
      const releaseYear =
        typeof candidate.releaseYear === 'number' &&
        Number.isInteger(candidate.releaseYear) &&
        candidate.releaseYear > 1880 &&
        candidate.releaseYear < 2200
          ? candidate.releaseYear
          : undefined;

      const existing = byId.get(id);
      if (existing && existing.addedAt >= addedAt) continue;

      byId.set(id, {
        id,
        title,
        type,
        ...(releaseYear ? { releaseYear } : {}),
        ...(isSafeImageUrl(candidate.posterUrl) ? { posterUrl: candidate.posterUrl } : {}),
        ...(isSafeImageUrl(candidate.backdropUrl) ? { backdropUrl: candidate.backdropUrl } : {}),
        addedAt,
      });
    }

    return Array.from(byId.values())
      .sort((a, b) => b.addedAt - a.addedAt)
      .slice(0, Math.max(1, maxItems));
  } catch {
    return [];
  }
}

export function recentItemToMediaItem(entry: RecentSearchItem): MediaItem {
  const seed = hashSeed(entry.id);
  const motif = MOTIFS[seed % MOTIFS.length];
  return {
    id: entry.id,
    title: entry.title,
    type: entry.type,
    releaseYear: entry.releaseYear,
    genres: [],
    cast: [],
    posterUrl: entry.posterUrl,
    backdropUrl: entry.backdropUrl,
    artwork: {
      motif,
      baseColor: '#171923',
      secondaryColor: '#25293A',
      accentColor: '#647CFF',
      glowColor: '#8B9BFF',
      seed,
    },
    popularityScore: 0,
  };
}
