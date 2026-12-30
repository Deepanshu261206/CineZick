import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SERVERS,
  buildBingeapiEmbedUrl,
  getAdjacentEpisode,
  getAvailableSeasons,
  getEmbedTargetForItem,
  getEpisodeCountForSeason,
} from './bingeapiPlayer.ts';
import type { MediaItem } from '../types/media.ts';

function makeItem(overrides: Partial<MediaItem> = {}): MediaItem {
  return {
    id: 'tmdb-movie-27205',
    title: 'Inception',
    type: 'movie',
    genres: ['Sci-Fi'],
    cast: [],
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

test('buildBingeapiEmbedUrl matches the exact movie and TV URL formats with unencoded server commas and right_click=0', () => {
  assert.equal(
    buildBingeapiEmbedUrl({ mediaType: 'movie', id: '27205' }),
    `https://bingeapi.st/embed/movie/27205?sub_lang=eng&sub_os=1&servers=${DEFAULT_SERVERS}&right_click=0`
  );

  assert.equal(
    buildBingeapiEmbedUrl({
      mediaType: 'tv',
      id: '1396',
      season: 1,
      episode: 1,
    }),
    `https://bingeapi.st/embed/tv/1396/1/1?sub_lang=eng&sub_os=1&servers=${DEFAULT_SERVERS}&right_click=0`
  );

  assert.equal(
    buildBingeapiEmbedUrl({
      mediaType: 'tv',
      id: '1396',
      season: 1,
      episode: 2,
      title: '0',
    }),
    `https://bingeapi.st/embed/tv/1396/1/2?sub_lang=eng&sub_os=1&servers=${DEFAULT_SERVERS}&right_click=0&title=0`
  );

  assert.equal(
    buildBingeapiEmbedUrl({
      mediaType: 'movie',
      id: '27205',
      title: '1',
      resume: '0',
    }),
    `https://bingeapi.st/embed/movie/27205?sub_lang=eng&sub_os=1&servers=${DEFAULT_SERVERS}&right_click=0&title=1&resume=0`
  );
});

test('buildBingeapiEmbedUrl validates IDs and sanitizes invalid parameters', () => {
  assert.equal(buildBingeapiEmbedUrl({ mediaType: 'movie', id: 'not-valid' }), null);
  assert.equal(
    buildBingeapiEmbedUrl({ mediaType: 'tv', id: '1396/../1', season: 1, episode: 1 }),
    null
  );

  assert.equal(
    buildBingeapiEmbedUrl({
      mediaType: 'tv',
      id: '1396',
      season: 0,
      episode: -2,
      subLang: 'invalid!',
      subOs: '9',
      servers: '80,bad',
      rightClick: '9',
    }),
    `https://bingeapi.st/embed/tv/1396/1/1?sub_lang=eng&sub_os=1&servers=${DEFAULT_SERVERS}&right_click=0`
  );
});

test('getEmbedTargetForItem extracts TMDB IDs from entity id and attribution', () => {
  assert.deepEqual(getEmbedTargetForItem(makeItem()), {
    mediaType: 'movie',
    id: '27205',
  });

  assert.deepEqual(
    getEmbedTargetForItem(
      makeItem({
        id: 'tmdb-tv-1396',
        type: 'tv',
      })
    ),
    {
      mediaType: 'tv',
      id: '1396',
    }
  );

  assert.equal(getEmbedTargetForItem(makeItem({ id: 'custom-unknown' })), null);
});

test('TV season and episode helpers navigate across season boundaries', () => {
  const show = makeItem({
    id: 'tmdb-tv-1396',
    type: 'tv',
    seasonList: [
      { seasonNumber: 1, name: 'Season 1', episodeCount: 7 },
      { seasonNumber: 2, name: 'Season 2', episodeCount: 13 },
    ],
  });

  const seasons = getAvailableSeasons(show);
  assert.equal(seasons.length, 2);
  assert.equal(getEpisodeCountForSeason(seasons, 1), 7);
  assert.deepEqual(getAdjacentEpisode(seasons, 1, 7, 'next'), {
    season: 2,
    episode: 1,
  });
  assert.deepEqual(getAdjacentEpisode(seasons, 2, 1, 'prev'), {
    season: 1,
    episode: 7,
  });
  assert.equal(getAdjacentEpisode(seasons, 1, 1, 'prev'), null);
  assert.equal(getAdjacentEpisode(seasons, 2, 13, 'next'), null);
});
