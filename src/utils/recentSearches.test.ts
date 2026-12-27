import assert from 'node:assert/strict';
import test from 'node:test';
import type { MediaItem } from '../types/media.ts';
import {
  addRecentSearchItem,
  parseRecentSearchItems,
  recentItemToMediaItem,
  removeRecentSearchItem,
} from './recentSearches.ts';

function makeMedia(id: string, title: string, type: 'movie' | 'tv' = 'movie', year = 2024): MediaItem {
  return {
    id,
    title,
    type,
    releaseYear: year,
    genres: [],
    cast: [],
    posterUrl: '/api/metadata/image/w500/sample.jpg',
    backdropUrl: '/api/metadata/image/w1280/sample_bg.jpg',
    artwork: {
      motif: 'horizon',
      baseColor: '#171923',
      secondaryColor: '#25293A',
      accentColor: '#647CFF',
      glowColor: '#8B9BFF',
      seed: 7,
    },
    popularityScore: 100,
  };
}

test('addRecentSearchItem deduplicates by id, promotes latest selection first, and caps count', () => {
  const got = makeMedia('tmdb-tv-1399', 'Game of Thrones', 'tv', 2011);
  const dune = makeMedia('tmdb-movie-1170608', 'Dune: Part Three', 'movie', 2026);
  const bb = makeMedia('tmdb-tv-1396', 'Breaking Bad', 'tv', 2008);

  let list = addRecentSearchItem([], got, 2, 100);
  list = addRecentSearchItem(list, dune, 2, 200);
  assert.deepEqual(list.map((i) => i.id), ['tmdb-movie-1170608', 'tmdb-tv-1399']);

  // Re-selecting Game of Thrones moves it to the top
  list = addRecentSearchItem(list, got, 2, 300);
  assert.deepEqual(list.map((i) => i.id), ['tmdb-tv-1399', 'tmdb-movie-1170608']);

  // Adding a third caps at 2
  list = addRecentSearchItem(list, bb, 2, 400);
  assert.deepEqual(list.map((i) => i.id), ['tmdb-tv-1396', 'tmdb-tv-1399']);
});

test('removeRecentSearchItem removes the matching title by id', () => {
  const got = makeMedia('tmdb-tv-1399', 'Game of Thrones', 'tv', 2011);
  const dune = makeMedia('tmdb-movie-1170608', 'Dune: Part Three', 'movie', 2026);
  const list = addRecentSearchItem(addRecentSearchItem([], got, 8, 1), dune, 8, 2);
  assert.deepEqual(removeRecentSearchItem(list, 'tmdb-tv-1399').map((i) => i.id), [
    'tmdb-movie-1170608',
  ]);
});

test('parseRecentSearchItems validates ids, strips unsafe image URLs, and sorts newest first', () => {
  const raw = JSON.stringify([
    {
      id: 'tmdb-tv-1399',
      title: 'Game of Thrones',
      type: 'tv',
      releaseYear: 2011,
      posterUrl: 'javascript:alert(1)',
      addedAt: 500,
    },
    { id: 'invalid-id', title: 'Bad', type: 'movie', addedAt: 900 },
    {
      id: 'tmdb-movie-27205',
      title: 'Inception',
      type: 'movie',
      releaseYear: 2010,
      posterUrl: '/api/metadata/image/w500/inception.jpg',
      addedAt: 800,
    },
  ]);

  const parsed = parseRecentSearchItems(raw);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].id, 'tmdb-movie-27205');
  assert.equal(parsed[1].id, 'tmdb-tv-1399');
  assert.equal(parsed[1].posterUrl, undefined);

  const fallback = recentItemToMediaItem(parsed[0]);
  assert.equal(fallback.title, 'Inception');
  assert.equal(fallback.type, 'movie');
});
