import test from 'node:test';
import assert from 'node:assert/strict';
import type { MediaItem } from '../types/media';
import {
  buildCategorySections,
  filterMediaItems,
  formatRuntimeOrSeasons,
  getHeroFeaturedItems,
  getRelatedTitles,
  searchCatalog,
} from './catalogFilters';

function makeItem(overrides: Partial<MediaItem> & { id: string; title: string }): MediaItem {
  return {
    type: 'movie',
    genres: [],
    cast: [],
    popularityScore: 50,
    artwork: {
      motif: 'monolith',
      baseColor: '#101116',
      secondaryColor: '#1b263d',
      accentColor: '#647cff',
      glowColor: '#9b8aff',
      seed: 1,
    },
    ...overrides,
  };
}

const FIXTURE: MediaItem[] = [
  makeItem({
    id: 'Q1',
    title: 'Solar Rift',
    type: 'movie',
    releaseYear: 2024,
    releaseDate: '2024-05-01',
    genres: ['Sci-Fi', 'Thriller'],
    directorOrCreator: 'Ada Director',
    runtimeMinutes: 138,
    posterUrl: 'https://thumb.wikimedia.org/test.jpg',
    synopsis: 'A real description.',
    popularityScore: 95,
  }),
  makeItem({
    id: 'Q2',
    title: 'Harbor Fog',
    type: 'movie',
    releaseYear: 2021,
    releaseDate: '2021-10-12',
    genres: ['Horror', 'Thriller'],
    popularityScore: 88,
  }),
  makeItem({
    id: 'Q3',
    title: 'Iron Run',
    type: 'movie',
    releaseYear: 2023,
    genres: ['Action'],
    popularityScore: 90,
  }),
  makeItem({
    id: 'Q4',
    title: 'Winter Train',
    type: 'movie',
    releaseYear: 2020,
    genres: ['Romance', 'Drama'],
    popularityScore: 82,
  }),
  makeItem({
    id: 'Q5',
    title: 'Signal Tower',
    type: 'tv',
    releaseYear: 2025,
    releaseDate: '2025-01-15',
    seasons: 2,
    genres: ['Sci-Fi', 'Mystery'],
    popularityScore: 92,
  }),
  makeItem({
    id: 'Q6',
    title: 'Quiet Bay',
    type: 'tv',
    seasons: 1,
    genres: ['Drama'],
    popularityScore: 76,
  }),
];

test('buildCategorySections labels first section Popular Movies when no live trending data exists', () => {
  const sections = buildCategorySections(FIXTURE);
  assert.deepEqual(
    sections.map((s) => s.title),
    [
      'Popular Movies',
      'Top 10 Movies',
      'More Popular Movies',
      'Action',
      'Thriller',
      'Horror',
      'Romance',
      'Popular TV Series',
      'Recently Added',
    ]
  );

  const first = sections.find((s) => s.id === 'trending')!;
  assert.equal(first.isLiveTrending, false);
  assert.ok(first.items.every((item) => item.type === 'movie'));
});

test('buildCategorySections labels first section Trending Now when live trending entries are present', () => {
  const withLiveTrends = FIXTURE.map((item, idx) =>
    idx < 4
      ? {
          ...item,
          trendingRank: idx + 1,
          trendingViews: 50000 - idx * 5000,
          trendingDate: '2026-12-18',
          trendingSource: 'TMDB Daily Trending',
        }
      : item
  );
  const sections = buildCategorySections(withLiveTrends);
  const first = sections.find((s) => s.id === 'trending')!;
  assert.equal(first.title, 'Trending Now');
  assert.equal(first.isLiveTrending, true);
  assert.equal(first.trendingDate, '2026-12-18');
  assert.equal(first.trendingSourceName, 'TMDB Daily Trending');
  assert.equal(sections.find((s) => s.id === 'popular-movies')?.title, 'Popular Movies');
});

test('filterMediaItems handles optional fields gracefully without throwing', () => {
  const moviesOnly = filterMediaItems(FIXTURE, { type: 'movie' });
  assert.ok(moviesOnly.every((item) => item.type === 'movie'));

  const thrillerMovies = filterMediaItems(FIXTURE, {
    type: 'movie',
    genre: 'Thriller',
    sortBy: 'newest',
  });
  assert.equal(thrillerMovies[0].id, 'Q1');

  const alphaSorted = filterMediaItems(FIXTURE, { sortBy: 'title' });
  assert.ok(alphaSorted[0].title.localeCompare(alphaSorted[1].title) <= 0);
});

test('searchCatalog matches titles, directors, genres, and years case-insensitively', () => {
  assert.equal(searchCatalog(FIXTURE, '   ').length, 0);
  assert.equal(searchCatalog(FIXTURE, 'solar rift')[0]?.id, 'Q1');
  assert.equal(searchCatalog(FIXTURE, 'ada director')[0]?.id, 'Q1');
  assert.equal(searchCatalog(FIXTURE, '2025')[0]?.id, 'Q5');
  assert.equal(searchCatalog(FIXTURE, 'romance')[0]?.id, 'Q4');
  assert.equal(searchCatalog(FIXTURE, 'missingxyz').length, 0);
});

test('getHeroFeaturedItems prefers a movie with verified image and description', () => {
  const hero = getHeroFeaturedItems(FIXTURE)[0];
  assert.equal(hero.id, 'Q1');
});

test('getRelatedTitles excludes target item and ranks shared genres higher', () => {
  const target = FIXTURE.find((i) => i.id === 'Q1')!;
  const related = getRelatedTitles(FIXTURE, target, 3);
  assert.equal(related.length, 3);
  assert.ok(related.every((item) => item.id !== target.id));
  assert.equal(related[0].id, 'Q2');
});

test('formatRuntimeOrSeasons returns null when runtime or seasons are absent', () => {
  assert.equal(formatRuntimeOrSeasons(FIXTURE[0]), '2h 18m');
  assert.equal(formatRuntimeOrSeasons(FIXTURE[4]), '2 Seasons');
  assert.equal(formatRuntimeOrSeasons(FIXTURE[5]), '1 Season');
  assert.equal(formatRuntimeOrSeasons(FIXTURE[1]), null);
});
