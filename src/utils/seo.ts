import type { MediaItem } from '../types/media.ts';
import type { AppView } from './appRoute.ts';
import { buildDocumentTitle } from './appRoute.ts';

export const DEFAULT_SITE_ORIGIN = 'https://cinezick.online';
export const SITE_NAME = 'CineZick';
export const DEFAULT_OG_IMAGE_PATH = '/og-image.jpg';
export const HOME_META_TITLE = 'CineZick — Stream & Discover Movies and TV Shows';
export const HOME_META_DESCRIPTION =
  'Discover and watch trending movies, top-rated TV series, cast info, and episode guides on CineZick. Browse curated collections with instant search.';

const CATEGORY_DESCRIPTIONS: Record<string, string> = {
  trending:
    'See the movies and TV shows trending right now on CineZick. Updated daily with ratings, synopses, and full episode guides.',
  'top-10':
    'Explore the top 10 most popular movies and TV series on CineZick, complete with ratings, cast details, and instant streaming.',
  'popular-movies':
    'Browse the most popular movies on CineZick with ratings, cast info, release dates, and instant playback.',
  'popular-tv':
    'Explore popular TV series and binge-worthy shows on CineZick with full season lists and episode guides.',
  action:
    'Discover top action movies and high-intensity TV series on CineZick. Filter, search, and watch in seconds.',
  thriller:
    'Watch gripping thriller movies and suspenseful TV series on CineZick with ratings, trailers info, and cast guides.',
  horror:
    'Browse scary horror movies and supernatural TV shows on CineZick. Find your next late-night watch.',
  romance:
    'Explore romantic movies and drama series on CineZick with audience ratings, cast profiles, and curated picks.',
  'recently-added':
    'Check out the latest movies and TV shows added to CineZick, updated regularly with fresh releases.',
};

export interface RouteSeoData {
  title: string;
  description: string;
  canonicalUrl: string;
  robots: string;
  ogType: 'website' | 'video.movie' | 'video.tv_show';
  ogImage: string;
  ogImageAlt: string;
  jsonLd: Record<string, unknown> | null;
}

export interface RouteSeoContext {
  origin?: string;
  categoryTitle?: string | null;
  item?: MediaItem | null;
  isPlaying?: boolean;
  season?: number;
  episode?: number;
  notFound?: boolean;
}

export function normalizeOrigin(rawOrigin?: string): string {
  const candidate = (rawOrigin || DEFAULT_SITE_ORIGIN).trim().replace(/\/+$/, '');
  if (!candidate) return DEFAULT_SITE_ORIGIN;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return DEFAULT_SITE_ORIGIN;
    }
    return parsed.origin;
  } catch {
    return DEFAULT_SITE_ORIGIN;
  }
}

export function truncateDescription(text: string, maxLength = 158): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (cleaned.length <= maxLength) return cleaned;
  const sliced = cleaned.slice(0, maxLength - 1);
  const lastSpace = sliced.lastIndexOf(' ');
  const trimmed = lastSpace > 90 ? sliced.slice(0, lastSpace) : sliced;
  return `${trimmed.replace(/[.,;:!?-]+$/, '')}…`;
}

function toAbsoluteUrl(urlOrPath: string | undefined, origin: string): string {
  if (!urlOrPath || !urlOrPath.trim()) {
    return `${origin}${DEFAULT_OG_IMAGE_PATH}`;
  }
  const trimmed = urlOrPath.trim();
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  if (trimmed.startsWith('/')) {
    return `${origin}${trimmed}`;
  }
  return `${origin}/${trimmed}`;
}

export function buildItemJsonLd(item: MediaItem, canonicalUrl: string, origin: string): Record<string, unknown> {
  const isTv = item.type === 'tv';
  const imageUrl = toAbsoluteUrl(item.backdropUrl || item.posterUrl, origin);
  const genres = (item.rawGenres && item.rawGenres.length > 0 ? item.rawGenres : item.genres).slice(0, 6);

  const schema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': isTv ? 'TVSeries' : 'Movie',
    name: item.title,
    url: canonicalUrl,
    image: imageUrl,
  };

  if (item.synopsis?.trim()) {
    schema.description = item.synopsis.trim();
  }
  if (item.releaseDate?.trim()) {
    schema.datePublished = item.releaseDate.trim();
  } else if (item.releaseYear) {
    schema.datePublished = String(item.releaseYear);
  }
  if (genres.length > 0) {
    schema.genre = genres;
  }
  if (typeof item.rating === 'number' && Number.isFinite(item.rating) && item.rating > 0) {
    schema.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: Number(item.rating.toFixed(1)),
      bestRating: 10,
      worstRating: 1,
    };
  }
  if (item.directorOrCreator?.trim()) {
    schema[isTv ? 'creator' : 'director'] = {
      '@type': 'Person',
      name: item.directorOrCreator.trim(),
    };
  }
  if (isTv && typeof item.seasons === 'number' && item.seasons > 0) {
    schema.numberOfSeasons = item.seasons;
  }
  if (isTv && typeof item.episodes === 'number' && item.episodes > 0) {
    schema.numberOfEpisodes = item.episodes;
  }
  if (!isTv && typeof item.runtimeMinutes === 'number' && item.runtimeMinutes > 0) {
    schema.duration = `PT${Math.round(item.runtimeMinutes)}M`;
  }
  if (item.cast.length > 0) {
    schema.actor = item.cast.slice(0, 8).map((name) => ({
      '@type': 'Person',
      name,
    }));
  }

  return schema;
}

export function buildRouteSeo(view: AppView, ctx: RouteSeoContext = {}): RouteSeoData {
  const origin = normalizeOrigin(ctx.origin);
  const defaultImage = `${origin}${DEFAULT_OG_IMAGE_PATH}`;

  switch (view.kind) {
    case 'home':
      return {
        title: HOME_META_TITLE,
        description: HOME_META_DESCRIPTION,
        canonicalUrl: `${origin}/`,
        robots: 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
        ogType: 'website',
        ogImage: defaultImage,
        ogImageAlt: 'CineZick — Stream & Discover Movies and TV Shows',
        jsonLd: null,
      };

    case 'movies': {
      const genre = view.initialGenre;
      const canonicalPath = genre ? `/movies?genre=${encodeURIComponent(genre)}` : '/movies';
      return {
        title: genre ? `${genre} Movies — Watch & Discover | CineZick` : 'Movies — Browse & Stream Popular Films | CineZick',
        description: genre
          ? `Discover the best ${genre.toLowerCase()} movies on CineZick with ratings, cast info, release dates, and instant streaming.`
          : 'Browse popular, trending, and top-rated movies on CineZick. Filter by genre, check ratings and cast, and watch instantly.',
        canonicalUrl: `${origin}${canonicalPath}`,
        robots: 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
        ogType: 'website',
        ogImage: defaultImage,
        ogImageAlt: genre ? `${genre} Movies on CineZick` : 'Movies on CineZick',
        jsonLd: null,
      };
    }

    case 'tv': {
      const genre = view.initialGenre;
      const canonicalPath = genre ? `/tv?genre=${encodeURIComponent(genre)}` : '/tv';
      return {
        title: genre ? `${genre} TV Shows — Episodes & Streaming | CineZick` : 'TV Shows — Browse Series & Episode Guides | CineZick',
        description: genre
          ? `Explore top ${genre.toLowerCase()} TV series on CineZick with complete season lists, episode guides, and instant playback.`
          : 'Browse trending and top-rated TV series on CineZick. Explore full season lists, episode guides, cast info, and watch online.',
        canonicalUrl: `${origin}${canonicalPath}`,
        robots: 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
        ogType: 'website',
        ogImage: defaultImage,
        ogImageAlt: genre ? `${genre} TV Shows on CineZick` : 'TV Shows on CineZick',
        jsonLd: null,
      };
    }

    case 'category': {
      const categoryTitle = ctx.categoryTitle?.trim() || 'Browse';
      const description =
        CATEGORY_DESCRIPTIONS[view.categoryId] ??
        `Browse ${categoryTitle.toLowerCase()} movies and TV shows on CineZick with ratings, cast details, and instant search.`;
      return {
        title: `${categoryTitle} — CineZick`,
        description,
        canonicalUrl: `${origin}/category/${encodeURIComponent(view.categoryId)}`,
        robots: 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
        ogType: 'website',
        ogImage: defaultImage,
        ogImageAlt: `${categoryTitle} on CineZick`,
        jsonLd: null,
      };
    }

    case 'detail': {
      if (ctx.notFound) {
        return {
          title: 'Title Not Found — CineZick',
          description: 'The requested movie or TV show could not be found on CineZick. Search our catalog to discover thousands of titles.',
          canonicalUrl: `${origin}/`,
          robots: 'noindex, follow',
          ogType: 'website',
          ogImage: defaultImage,
          ogImageAlt: 'CineZick — Stream & Discover Movies and TV Shows',
          jsonLd: null,
        };
      }

      const item = ctx.item;
      if (!item) {
        return {
          title: HOME_META_TITLE,
          description: HOME_META_DESCRIPTION,
          canonicalUrl: `${origin}/title/${encodeURIComponent(view.itemId.toLowerCase())}`,
          robots: 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
          ogType: 'website',
          ogImage: defaultImage,
          ogImageAlt: 'CineZick — Stream & Discover Movies and TV Shows',
          jsonLd: null,
        };
      }

      // Canonical URL strips ?play=1&s=...&e=... so every episode view consolidates authority on one page.
      const canonicalUrl = `${origin}/title/${encodeURIComponent(item.id.toLowerCase())}`;
      const title = buildDocumentTitle(view, {
        itemTitle: item.title,
        itemReleaseYear: item.releaseYear,
        itemType: item.type,
        isPlaying: ctx.isPlaying,
        season: ctx.season,
        episode: ctx.episode,
      });

      const yearSuffix = item.releaseYear ? ` (${item.releaseYear})` : '';
      const rawDescription = item.synopsis?.trim()
        ? `${item.title}${yearSuffix}: ${item.synopsis.trim()}`
        : `Watch ${item.title}${yearSuffix} on CineZick. View cast, ratings, ${
            item.type === 'tv' ? 'season lists, episode guides,' : 'runtime, release details,'
          } and start streaming instantly.`;

      const ogImage = toAbsoluteUrl(item.backdropUrl || item.posterUrl, origin);

      return {
        title,
        description: truncateDescription(rawDescription, 158),
        canonicalUrl,
        robots: 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
        ogType: item.type === 'tv' ? 'video.tv_show' : 'video.movie',
        ogImage,
        ogImageAlt: `${item.title}${yearSuffix} on CineZick`,
        jsonLd: buildItemJsonLd(item, canonicalUrl, origin),
      };
    }
  }
}

function upsertMetaTag(attrName: 'name' | 'property', key: string, content: string): void {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attrName}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertLinkTag(rel: string, href: string): void {
  let el = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

const ROUTE_JSONLD_ID = 'cinezick-route-jsonld';

export function applyDocumentSeo(seo: RouteSeoData): void {
  document.title = seo.title;

  upsertMetaTag('name', 'description', seo.description);
  upsertMetaTag('name', 'robots', seo.robots);

  upsertLinkTag('canonical', seo.canonicalUrl);

  upsertMetaTag('property', 'og:site_name', SITE_NAME);
  upsertMetaTag('property', 'og:type', seo.ogType);
  upsertMetaTag('property', 'og:url', seo.canonicalUrl);
  upsertMetaTag('property', 'og:title', seo.title);
  upsertMetaTag('property', 'og:description', seo.description);
  upsertMetaTag('property', 'og:image', seo.ogImage);
  upsertMetaTag('property', 'og:image:alt', seo.ogImageAlt);

  upsertMetaTag('name', 'twitter:card', 'summary_large_image');
  upsertMetaTag('name', 'twitter:url', seo.canonicalUrl);
  upsertMetaTag('name', 'twitter:title', seo.title);
  upsertMetaTag('name', 'twitter:description', seo.description);
  upsertMetaTag('name', 'twitter:image', seo.ogImage);
  upsertMetaTag('name', 'twitter:image:alt', seo.ogImageAlt);

  const existingJsonLd = document.getElementById(ROUTE_JSONLD_ID);
  if (!seo.jsonLd) {
    if (existingJsonLd) existingJsonLd.remove();
    return;
  }

  const scriptEl =
    existingJsonLd instanceof HTMLScriptElement
      ? existingJsonLd
      : (() => {
          const el = document.createElement('script');
          el.id = ROUTE_JSONLD_ID;
          el.type = 'application/ld+json';
          document.head.appendChild(el);
          return el;
        })();

  scriptEl.textContent = JSON.stringify(seo.jsonLd);
}
