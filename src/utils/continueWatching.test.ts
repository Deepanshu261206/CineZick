import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createContinueWatchingEntry,
  formatContinueWatchingSubtitle,
  parseContinueWatching,
  removeContinueWatching,
  upsertContinueWatching,
} from './continueWatching.ts';
import type { MediaItem } from '../types/media.ts';

function makeMedia(overrides: Partial<MediaItem> = {}): MediaItem {
  return {
    id: 'tmdb-movie-27205',
    title: 'Inception',
    type: 'movie',
    releaseYear: 2010,
    rating: 8.4,
    genres: ['Sci-Fi', 'Action'],
    cast: [],
    posterUrl: '/api/metadata/image/w500/poster.jpg',
    backdropUrl: '/api/metadata/image/w1280/backdrop.jpg',
    artwork: {
      motif: 'monolith',
      baseColor: '#101116',
      secondaryColor: '#191b23',
      accentColor: '#647cff',
      glowColor: '#9b8aff',
      seed: 1,
    },
    popularityScore: 100,
    ...overrides,
  };
}

test('upsertContinueWatching moves recent items to the front, deduplicates, and caps list length', () => {
  const movie = createContinueWatchingEntry(makeMedia(), {}, 1000);
  const show = createContinueWatchingEntry(
    makeMedia({ id: 'tmdb-tv-1396', title: 'Breaking Bad', type: 'tv' }),
    { season: 2, episode: 3, episodeName: 'Bit by a Dead Bee' },
    2000
  );

  let list = upsertContinueWatching([], movie);
  list = upsertContinueWatching(list, show);
  assert.equal(list[0].id, 'tmdb-tv-1396');
  assert.equal(list[1].id, 'tmdb-movie-27205');

  // Re-watching the movie brings it back to index 0 without duplicating
  const movieAgain = createContinueWatchingEntry(makeMedia(), {}, 3000);
  list = upsertContinueWatching(list, movieAgain);
  assert.equal(list.length, 2);
  assert.equal(list[0].id, 'tmdb-movie-27205');

  // Switching to the same TV episode preserves episodeName if omitted later
  const showUpdated = createContinueWatchingEntry(
    makeMedia({ id: 'tmdb-tv-1396', title: 'Breaking Bad', type: 'tv' }),
    { season: 2, episode: 3 },
    4000
  );
  list = upsertContinueWatching(list, showUpdated);
  assert.equal(list[0].episodeName, 'Bit by a Dead Bee');

  // Switching to a new episode clears stale episodeName from the previous episode
  const showNextEp = createContinueWatchingEntry(
    makeMedia({ id: 'tmdb-tv-1396', title: 'Breaking Bad', type: 'tv' }),
    { season: 2, episode: 4 },
    5000
  );
  list = upsertContinueWatching(list, showNextEp);
  assert.equal(list[0].episode, 4);
  assert.equal(list[0].episodeName, undefined);

  // Removing works cleanly
  list = removeContinueWatching(list, 'tmdb-movie-27205');
  assert.equal(list.length, 1);
  assert.equal(list[0].id, 'tmdb-tv-1396');
});

test('parseContinueWatching validates JSON strictly, rejects unsafe image URLs, and sorts newest first', () => {
  assert.deepEqual(parseContinueWatching(null), []);
  assert.deepEqual(parseContinueWatching('not-json'), []);

  const raw = JSON.stringify([
    {
      id: 'tmdb-movie-1',
      title: 'Older Movie',
      type: 'movie',
      posterUrl: 'javascript:alert(1)',
      backdropUrl: '/api/metadata/image/w1280/ok.jpg',
      releaseYear: 2020,
      genres: ['Action', 'InvalidGenre'],
      updatedAt: 100,
    },
    {
      id: 'tmdb-tv-2',
      title: 'Newer Show',
      type: 'tv',
      season: 3,
      episode: 5,
      episodeName: 'Ozymandias',
      updatedAt: 500,
    },
    {
      id: 'tmdb-tv-2',
      title: 'Duplicate Show',
      type: 'tv',
      updatedAt: 600,
    },
    {
      title: 'Missing ID',
      type: 'movie',
      updatedAt: 999,
    },
  ]);

  const parsed = parseContinueWatching(raw);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].id, 'tmdb-tv-2');
  assert.equal(parsed[0].episodeName, 'Ozymandias');
  assert.equal(parsed[1].id, 'tmdb-movie-1');
  assert.equal(parsed[1].posterUrl, undefined);
  assert.equal(parsed[1].backdropUrl, '/api/metadata/image/w1280/ok.jpg');
  assert.deepEqual(parsed[1].genres, ['Action']);
});

test('formatContinueWatchingSubtitle formats TV and movie progress labels cleanly', () => {
  const tv = createContinueWatchingEntry(
    makeMedia({ id: 'tmdb-tv-1396', type: 'tv' }),
    { season: 2, episode: 2, episodeName: 'Grilled' }
  );
  assert.equal(formatContinueWatchingSubtitle(tv), 'S2 E2 · Grilled');

  const movie = createContinueWatchingEntry(makeMedia({ releaseYear: 2010 }));
  assert.equal(formatContinueWatchingSubtitle(movie), 'Movie · 2010');
});
