import type {
  CatalogQueryFilters,
  CategoryId,
  CategorySection,
  Genre,
  MediaItem,
  SortOption,
} from '../types/media';

export const ALL_GENRES: Genre[] = [
  'Action',
  'Thriller',
  'Horror',
  'Romance',
  'Sci-Fi',
  'Drama',
  'Mystery',
  'Crime',
];

export function sortMediaItems(items: MediaItem[], sortBy: SortOption = 'popular'): MediaItem[] {
  const copy = [...items];
  switch (sortBy) {
    case 'rating':
      return copy.sort((a, b) => {
        const aHas = typeof a.rating === 'number';
        const bHas = typeof b.rating === 'number';
        if (aHas && bHas) return (b.rating ?? 0) - (a.rating ?? 0) || b.popularityScore - a.popularityScore;
        if (aHas) return -1;
        if (bHas) return 1;
        return b.popularityScore - a.popularityScore;
      });
    case 'newest':
      return copy.sort((a, b) => {
        const yearDiff = (b.releaseYear ?? 0) - (a.releaseYear ?? 0);
        if (yearDiff !== 0) return yearDiff;
        const dateDiff = (b.releaseDate ?? b.addedAt ?? '').localeCompare(
          a.releaseDate ?? a.addedAt ?? ''
        );
        if (dateDiff !== 0) return dateDiff;
        return b.popularityScore - a.popularityScore;
      });
    case 'title':
      return copy.sort((a, b) => a.title.localeCompare(b.title));
    case 'popular':
    default:
      return copy.sort(
        (a, b) => b.popularityScore - a.popularityScore || (b.releaseYear ?? 0) - (a.releaseYear ?? 0)
      );
  }
}

export function filterMediaItems(items: MediaItem[], filters: CatalogQueryFilters = {}): MediaItem[] {
  const { type = 'all', genre = 'all', query = '', sortBy = 'popular' } = filters;
  const normalizedQuery = query.trim().toLowerCase();

  const filtered = items.filter((item) => {
    if (type !== 'all' && item.type !== type) {
      return false;
    }

    if (genre !== 'all' && !item.genres.includes(genre)) {
      return false;
    }

    if (normalizedQuery.length > 0) {
      const searchable = [
        item.title,
        item.releaseYear ? String(item.releaseYear) : '',
        item.directorOrCreator ?? '',
        item.synopsis ?? '',
        item.type === 'tv' ? 'tv series show' : 'movie film',
        ...item.genres,
        ...(item.rawGenres ?? []),
        ...item.cast,
      ]
        .join(' ')
        .toLowerCase();
      return searchable.includes(normalizedQuery);
    }

    return true;
  });

  return sortMediaItems(filtered, sortBy);
}

export function searchCatalog(items: MediaItem[], query: string): MediaItem[] {
  const trimmed = query.trim();
  if (!trimmed) {
    return [];
  }
  return filterMediaItems(items, { query: trimmed, sortBy: 'popular' });
}

export function getHeroFeaturedItems(items: MediaItem[], limit = 5): MediaItem[] {
  const maxCount = Math.max(1, Math.min(limit, 8));
  const selected: MediaItem[] = [];
  const seen = new Set<string>();

  const pushUnique = (list: MediaItem[]) => {
    for (const item of list) {
      if (selected.length >= maxCount) return;
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      selected.push(item);
    }
  };

  pushUnique(items.filter((item) => item.featuredHero));

  // Prioritize live-trending movies with backdrop/poster art and descriptions
  pushUnique(
    items
      .filter(
        (item) =>
          item.type === 'movie' &&
          typeof item.trendingRank === 'number' &&
          (item.backdropUrl || item.posterUrl) &&
          item.synopsis
      )
      .sort((a, b) => (a.trendingRank ?? 999) - (b.trendingRank ?? 999))
  );

  // Fill remaining slots with popular movies that have artwork and synopses
  pushUnique(
    sortMediaItems(
      items.filter(
        (item) =>
          item.type === 'movie' && (item.backdropUrl || item.posterUrl) && item.synopsis
      ),
      'popular'
    )
  );

  pushUnique(
    sortMediaItems(
      items.filter((item) => item.type === 'movie' && (item.backdropUrl || item.posterUrl)),
      'popular'
    )
  );

  pushUnique(sortMediaItems(items, 'popular'));
  return selected;
}

export function buildCategorySections(items: MediaItem[]): CategorySection[] {
  const explicitTrending = items
    .filter((item) => typeof item.trendingRank === 'number')
    .sort((a, b) => (a.trendingRank ?? 999) - (b.trendingRank ?? 999));

  const hasLiveTrending = explicitTrending.length >= 4;
  const trendingDate = explicitTrending.find((item) => item.trendingDate)?.trendingDate;
  const trendingSourceName =
    explicitTrending.find((item) => item.trendingSource)?.trendingSource ?? 'TMDB Daily Trending';

  const fallbackPopular = sortMediaItems(
    items.filter((item) => item.type === 'movie'),
    'popular'
  ).slice(0, 12);

  const trendingItems = hasLiveTrending ? explicitTrending : fallbackPopular;

  const explicitTopTen = items
    .filter((item) => item.type === 'movie' && typeof item.topTenRank === 'number')
    .sort((a, b) => (a.topTenRank ?? 999) - (b.topTenRank ?? 999));

  const topTenMovies = (
    explicitTopTen.length > 0
      ? explicitTopTen
      : sortMediaItems(
          items.filter((item) => item.type === 'movie'),
          'popular'
        )
  ).slice(0, 10);

  const topTenIds = new Set(topTenMovies.map((item) => item.id));
  const popularMoviesRaw = sortMediaItems(
    items.filter((item) => item.type === 'movie'),
    'popular'
  );
  // Show distinct feature films after Top 10 where enough titles exist so rows stay varied
  const distinctPopular = popularMoviesRaw.filter((item) => !topTenIds.has(item.id));
  const popularMovies = (distinctPopular.length >= 6 ? distinctPopular : popularMoviesRaw).slice(0, 12);

  const action = sortMediaItems(
    items.filter((item) => item.genres.includes('Action')),
    'popular'
  );

  const thriller = sortMediaItems(
    items.filter((item) => item.genres.includes('Thriller')),
    'popular'
  );

  const horror = sortMediaItems(
    items.filter((item) => item.genres.includes('Horror')),
    'popular'
  );

  const romance = sortMediaItems(
    items.filter((item) => item.genres.includes('Romance')),
    'popular'
  );

  const popularTv = sortMediaItems(
    items.filter((item) => item.type === 'tv'),
    'popular'
  );

  const recentlyAdded = [...items]
    .sort(
      (a, b) =>
        (b.releaseDate ?? b.addedAt ?? '').localeCompare(a.releaseDate ?? a.addedAt ?? '') ||
        (b.releaseYear ?? 0) - (a.releaseYear ?? 0) ||
        b.popularityScore - a.popularityScore
    )
    .slice(0, 12);

  const allSections: CategorySection[] = [
    {
      id: 'trending',
      title: hasLiveTrending ? 'Trending Now' : 'Popular Movies',
      description: hasLiveTrending
        ? trendingDate
          ? `Today's most popular movies and series on TMDB (${trendingDate}).`
          : "Today's most popular movies and series on TMDB."
        : 'Popular feature films ranked by TMDB popularity.',
      items: trendingItems,
      isLiveTrending: hasLiveTrending,
      trendingSourceName: hasLiveTrending ? trendingSourceName : undefined,
      trendingDate: hasLiveTrending ? trendingDate : undefined,
    },
    {
      id: 'top-10',
      title: 'Top 10 Movies',
      description: 'Top-rated feature films from TMDB.',
      items: topTenMovies,
      showRanks: true,
    },
    {
      id: 'popular-movies',
      title: hasLiveTrending ? 'Popular Movies' : 'More Popular Movies',
      description: 'Popular feature films currently trending across TMDB.',
      items: popularMovies,
    },
    {
      id: 'action',
      title: 'Action',
      description: 'Action and adventure films from TMDB.',
      items: action,
    },
    {
      id: 'thriller',
      title: 'Thriller',
      description: 'Suspense and thriller titles from TMDB.',
      items: thriller,
    },
    {
      id: 'horror',
      title: 'Horror',
      description: 'Horror films and series from TMDB.',
      items: horror,
    },
    {
      id: 'romance',
      title: 'Romance',
      description: 'Romance and romantic drama titles from TMDB.',
      items: romance,
    },
    {
      id: 'popular-tv',
      title: 'Popular TV Series',
      description: 'Popular television series on TMDB.',
      items: popularTv,
    },
    {
      id: 'recently-added',
      title: 'Recently Added',
      description: 'Recent releases ordered by release date.',
      items: recentlyAdded,
    },
  ];

  return allSections.filter((section) => section.items.length > 0);
}

export function getCategorySectionById(
  items: MediaItem[],
  id: CategoryId
): CategorySection | undefined {
  return buildCategorySections(items).find((section) => section.id === id);
}

export function getRelatedTitles(items: MediaItem[], target: MediaItem, limit = 8): MediaItem[] {
  const candidates = items.filter((item) => item.id !== target.id);
  const scored = candidates.map((item) => {
    const sharedGenres = item.genres.filter((g) => target.genres.includes(g)).length;
    const sameTypeBonus = item.type === target.type ? 1 : 0;
    const popularityBonus = Math.min(item.popularityScore / 100, 1);
    return { item, score: sharedGenres * 3 + sameTypeBonus + popularityBonus };
  });
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.item);
}

export function formatRuntimeOrSeasons(item: MediaItem): string | null {
  if (item.type === 'movie' && item.runtimeMinutes) {
    const hours = Math.floor(item.runtimeMinutes / 60);
    const mins = item.runtimeMinutes % 60;
    return hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;
  }
  if (item.type === 'tv' && item.seasons) {
    return item.seasons === 1 ? '1 Season' : `${item.seasons} Seasons`;
  }
  return null;
}
