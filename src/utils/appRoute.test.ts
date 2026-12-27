import assert from 'node:assert/strict';
import test from 'node:test';
import { buildAppPath, getRouteRefreshKey, parseAppLocation } from './appRoute.ts';

test('parseAppLocation parses home, movies, tv, and valid category paths', () => {
  assert.deepEqual(parseAppLocation('/'), { kind: 'home' });
  assert.deepEqual(parseAppLocation('/movies/'), { kind: 'movies' });
  assert.deepEqual(parseAppLocation('/tv'), { kind: 'tv' });
  assert.deepEqual(parseAppLocation('/category/top-10'), {
    kind: 'category',
    categoryId: 'top-10',
  });
  assert.deepEqual(parseAppLocation('/category/unknown-id'), { kind: 'home' });
  assert.deepEqual(parseAppLocation('/something/random'), { kind: 'home' });
});

test('parseAppLocation parses movie and TV detail routes with playback query params safely', () => {
  assert.deepEqual(parseAppLocation('/title/tmdb-movie-1170608', '?play=1'), {
    kind: 'detail',
    itemId: 'tmdb-movie-1170608',
    autoPlay: true,
  });

  assert.deepEqual(parseAppLocation('/title/tmdb-tv-1396', '?play=1&s=2&e=4'), {
    kind: 'detail',
    itemId: 'tmdb-tv-1396',
    autoPlay: true,
    initialSeason: 2,
    initialEpisode: 4,
  });

  // Invalid bounds / IDs are dropped safely
  assert.deepEqual(parseAppLocation('/title/tmdb-tv-1396', '?s=-3&e=9999'), {
    kind: 'detail',
    itemId: 'tmdb-tv-1396',
    autoPlay: false,
  });
  assert.deepEqual(parseAppLocation('/title/not-a-valid-id'), { kind: 'home' });
});

test('buildAppPath and getRouteRefreshKey produce clean, stable URLs and refresh keys', () => {
  assert.equal(buildAppPath({ kind: 'home' }), '/');
  assert.equal(buildAppPath({ kind: 'movies' }), '/movies');
  assert.equal(buildAppPath({ kind: 'tv' }), '/tv');
  assert.equal(buildAppPath({ kind: 'category', categoryId: 'popular-movies' }), '/category/popular-movies');
  assert.equal(
    buildAppPath({ kind: 'detail', itemId: 'tmdb-movie-27205', autoPlay: true }),
    '/title/tmdb-movie-27205?play=1'
  );
  assert.equal(
    buildAppPath({
      kind: 'detail',
      itemId: 'tmdb-tv-1396',
      autoPlay: true,
      initialSeason: 3,
      initialEpisode: 7,
    }),
    '/title/tmdb-tv-1396?play=1&s=3&e=7'
  );

  assert.equal(getRouteRefreshKey({ kind: 'home' }), 'home');
  assert.equal(
    getRouteRefreshKey({ kind: 'detail', itemId: 'tmdb-tv-1396', initialSeason: 1 }),
    getRouteRefreshKey({ kind: 'detail', itemId: 'tmdb-tv-1396', initialSeason: 3 })
  );
  assert.notEqual(
    getRouteRefreshKey({ kind: 'detail', itemId: 'tmdb-movie-27205' }),
    getRouteRefreshKey({ kind: 'detail', itemId: 'tmdb-movie-1170608' })
  );
});

test('parseAppLocation and buildAppPath support valid ?genre= query params on movies and tv', () => {
  assert.deepEqual(parseAppLocation('/movies', '?genre=Sci-Fi'), {
    kind: 'movies',
    initialGenre: 'Sci-Fi',
  });
  assert.deepEqual(parseAppLocation('/tv', '?genre=crime'), {
    kind: 'tv',
    initialGenre: 'Crime',
  });
  assert.deepEqual(parseAppLocation('/movies', '?genre=NotAGenre'), { kind: 'movies' });
  assert.equal(buildAppPath({ kind: 'movies', initialGenre: 'Sci-Fi' }), '/movies?genre=Sci-Fi');
  assert.equal(buildAppPath({ kind: 'tv', initialGenre: 'Drama' }), '/tv?genre=Drama');
});
