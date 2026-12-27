import type { CategoryId, Genre } from '../types/media.ts';

export type AppView =
  | { kind: 'home' }
  | { kind: 'movies'; initialGenre?: Genre }
  | { kind: 'tv'; initialGenre?: Genre }
  | { kind: 'category'; categoryId: CategoryId }
  | {
      kind: 'detail';
      itemId: string;
      autoPlay?: boolean;
      initialSeason?: number;
      initialEpisode?: number;
    };

const VALID_CATEGORIES = new Set<CategoryId>([
  'trending',
  'top-10',
  'popular-movies',
  'action',
  'thriller',
  'horror',
  'romance',
  'popular-tv',
  'recently-added',
]);

const VALID_GENRES: Genre[] = [
  'Action',
  'Thriller',
  'Horror',
  'Romance',
  'Sci-Fi',
  'Drama',
  'Mystery',
  'Crime',
];

function parseGenreParam(search: string): Genre | undefined {
  if (!search) return undefined;
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const raw = params.get('genre')?.trim().toLowerCase();
  if (!raw) return undefined;
  return VALID_GENRES.find((g) => g.toLowerCase() === raw);
}

const VALID_ENTITY_ID_RE = /^tmdb-(?:movie|tv)-\d{1,12}$/i;

function parsePositiveInt(raw: string | null, max: number): number | undefined {
  if (!raw || !/^\d+$/.test(raw)) return undefined;
  const num = Number(raw);
  if (!Number.isInteger(num) || num < 1 || num > max) return undefined;
  return num;
}

export function parseAppLocation(pathname: string, search = ''): AppView {
  const cleanPath = (pathname || '/').replace(/\/+$/, '') || '/';

  if (cleanPath === '/' || cleanPath === '/home') {
    return { kind: 'home' };
  }
  if (cleanPath === '/movies') {
    const initialGenre = parseGenreParam(search);
    return initialGenre ? { kind: 'movies', initialGenre } : { kind: 'movies' };
  }
  if (cleanPath === '/tv') {
    const initialGenre = parseGenreParam(search);
    return initialGenre ? { kind: 'tv', initialGenre } : { kind: 'tv' };
  }

  const categoryMatch = cleanPath.match(/^\/category\/([^/]+)$/);
  if (categoryMatch) {
    const rawCategory = decodeURIComponent(categoryMatch[1]) as CategoryId;
    if (VALID_CATEGORIES.has(rawCategory)) {
      return { kind: 'category', categoryId: rawCategory };
    }
    return { kind: 'home' };
  }

  const titleMatch = cleanPath.match(/^\/title\/([^/]+)$/);
  if (titleMatch) {
    const rawId = decodeURIComponent(titleMatch[1]).toLowerCase();
    if (!VALID_ENTITY_ID_RE.test(rawId)) {
      return { kind: 'home' };
    }

    const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
    const autoPlay = params.get('play') === '1';
    const isTv = rawId.startsWith('tmdb-tv-');
    const season = isTv ? parsePositiveInt(params.get('s'), 200) : undefined;
    const episode = isTv ? parsePositiveInt(params.get('e'), 500) : undefined;

    return {
      kind: 'detail',
      itemId: rawId,
      autoPlay,
      ...(season ? { initialSeason: season } : {}),
      ...(episode ? { initialEpisode: episode } : {}),
    };
  }

  return { kind: 'home' };
}

export function buildAppPath(view: AppView): string {
  switch (view.kind) {
    case 'home':
      return '/';
    case 'movies':
      return view.initialGenre
        ? `/movies?genre=${encodeURIComponent(view.initialGenre)}`
        : '/movies';
    case 'tv':
      return view.initialGenre
        ? `/tv?genre=${encodeURIComponent(view.initialGenre)}`
        : '/tv';
    case 'category':
      return `/category/${encodeURIComponent(view.categoryId)}`;
    case 'detail': {
      const base = `/title/${encodeURIComponent(view.itemId.toLowerCase())}`;
      const params = new URLSearchParams();
      if (view.autoPlay) {
        params.set('play', '1');
      }
      if (view.itemId.toLowerCase().startsWith('tmdb-tv-')) {
        if (view.initialSeason && view.initialSeason > 1) {
          params.set('s', String(Math.floor(view.initialSeason)));
        } else if (view.autoPlay && view.initialSeason === 1 && view.initialEpisode && view.initialEpisode > 1) {
          params.set('s', '1');
        }
        if (view.initialEpisode && view.initialEpisode > 1) {
          params.set('e', String(Math.floor(view.initialEpisode)));
        }
      }
      const query = params.toString();
      return query ? `${base}?${query}` : base;
    }
  }
}

export function getRouteRefreshKey(view: AppView): string {
  switch (view.kind) {
    case 'home':
      return 'home';
    case 'movies':
      return 'movies';
    case 'tv':
      return 'tv';
    case 'category':
      return `category:${view.categoryId}`;
    case 'detail':
      return `detail:${view.itemId.toLowerCase()}`;
  }
}

export interface DocumentTitleContext {
  categoryTitle?: string | null;
  itemTitle?: string | null;
  itemReleaseYear?: number;
  itemType?: 'movie' | 'tv';
  isPlaying?: boolean;
  season?: number;
  episode?: number;
  notFound?: boolean;
}

export function buildDocumentTitle(view: AppView, ctx: DocumentTitleContext = {}): string {
  switch (view.kind) {
    case 'home':
      return 'CineZick — Movie & TV Discovery';
    case 'movies':
      return 'Movies — CineZick';
    case 'tv':
      return 'TV Shows — CineZick';
    case 'category':
      return ctx.categoryTitle ? `${ctx.categoryTitle} — CineZick` : 'Browse — CineZick';
    case 'detail': {
      if (ctx.notFound) return 'Title Not Found — CineZick';
      const title = ctx.itemTitle?.trim();
      if (!title) return 'CineZick — Movie & TV Discovery';
      if (ctx.isPlaying && ctx.itemType === 'tv' && ctx.season && ctx.episode) {
        return `${title} · S${ctx.season} E${ctx.episode} — CineZick`;
      }
      return ctx.itemReleaseYear
        ? `${title} (${ctx.itemReleaseYear}) — CineZick`
        : `${title} — CineZick`;
    }
  }
}
