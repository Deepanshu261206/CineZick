import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatElapsedOfTotal,
  formatShortRemaining,
  getPlaybackPercent,
  parseBingeapiPlayerMessage,
  parsePlaybackProgress,
  playbackKey,
  upsertPlaybackProgress,
} from './playbackProgress.ts';

test('playbackKey differentiates movies and TV episodes', () => {
  assert.equal(playbackKey('tmdb-movie-27205'), 'tmdb-movie-27205');
  assert.equal(playbackKey('tmdb-tv-1396', 1, 3), 'tmdb-tv-1396:S1E3');
});

test('upsertPlaybackProgress stores duration and auto-completes at >= 90%', () => {
  const map = upsertPlaybackProgress(
    {},
    'tmdb-tv-1396:S1E3',
    { currentTime: 1440, duration: 2940 },
    1000
  );
  assert.equal(Math.round(getPlaybackPercent(map['tmdb-tv-1396:S1E3']) ?? 0), 49);
  assert.equal(formatElapsedOfTotal(map['tmdb-tv-1396:S1E3']), '24m / 49m');
  assert.equal(formatShortRemaining(map['tmdb-tv-1396:S1E3']), '25m left');

  const done = upsertPlaybackProgress(
    map,
    'tmdb-tv-1396:S1E3',
    { currentTime: 2700, duration: 2940 },
    2000
  );
  assert.equal(done['tmdb-tv-1396:S1E3'].completed, true);
  assert.equal(getPlaybackPercent(done['tmdb-tv-1396:S1E3']), 100);
  assert.equal(formatShortRemaining(done['tmdb-tv-1396:S1E3']), 'Watched');
});

test('parsePlaybackProgress preserves time-only entries and drops zero-progress entries', () => {
  const raw = JSON.stringify({
    'tmdb-movie-27205': { currentTime: 3600, duration: 7200, updatedAt: 500 },
    bad: { currentTime: -5, duration: 100, updatedAt: 600 },
    empty: { currentTime: 0, duration: 0, updatedAt: 650 },
    timeOnly: { currentTime: 600, duration: 0, updatedAt: 700 },
  });
  const parsed = parsePlaybackProgress(raw);
  assert.deepEqual(Object.keys(parsed).sort(), ['timeOnly', 'tmdb-movie-27205']);
  assert.equal(getPlaybackPercent(parsed['tmdb-movie-27205']), 50);
  assert.equal(getPlaybackPercent(parsed.timeOnly), null);
  assert.equal(getPlaybackPercent(parsed.timeOnly, 2400), 25);

  const preserved = upsertPlaybackProgress(
    parsed,
    'tmdb-movie-27205',
    { currentTime: 4000, duration: 0 },
    900
  );
  assert.equal(preserved['tmdb-movie-27205'].duration, 7200);
  assert.equal(preserved['tmdb-movie-27205'].currentTime, 4000);
});

test('parseBingeapiPlayerMessage handles both origin and source tags and payload variants', () => {
  assert.deepEqual(
    parseBingeapiPlayerMessage({ origin: 'bingeapi_player', event: 'time', info: '125' }, 3000),
    { type: 'time', currentTime: 125, duration: 3000 }
  );
  assert.deepEqual(
    parseBingeapiPlayerMessage(
      JSON.stringify({
        source: 'bingeapi_player',
        event: 'timeupdate',
        info: { currentTime: 400, duration: 2400 },
      })
    ),
    { type: 'time', currentTime: 400, duration: 2400 }
  );
  assert.deepEqual(
    parseBingeapiPlayerMessage({ origin: 'bingeapi_player', event: 'duration', info: 5400 }),
    { type: 'duration', duration: 5400 }
  );
  assert.deepEqual(
    parseBingeapiPlayerMessage({ origin: 'bingeapi_player', event: 'ended', info: null }, 2940),
    { type: 'ended', duration: 2940, currentTime: 2940 }
  );
  assert.equal(
    parseBingeapiPlayerMessage({ origin: 'other_widget', event: 'time', info: 50 }),
    null
  );
});

test('parseBingeapiPlayerMessage supports broadened formats only when trustedFrame is true', () => {
  assert.equal(
    parseBingeapiPlayerMessage({ type: 'PLAYER_EVENT', data: { event: 'timeupdate', currentTime: 90, duration: 1800 } }),
    null
  );
  assert.deepEqual(
    parseBingeapiPlayerMessage(
      { type: 'PLAYER_EVENT', data: { event: 'timeupdate', currentTime: 90, duration: 1800 } },
      undefined,
      { trustedFrame: true }
    ),
    { type: 'time', currentTime: 90, duration: 1800 }
  );
  assert.deepEqual(
    parseBingeapiPlayerMessage({ event: 'time', currentTime: 120, duration: 2400 }, undefined, {
      trustedFrame: true,
    }),
    { type: 'time', currentTime: 120, duration: 2400 }
  );
  assert.deepEqual(
    parseBingeapiPlayerMessage({ currentTime: 300, duration: 3600 }, undefined, {
      trustedFrame: true,
    }),
    { type: 'time', currentTime: 300, duration: 3600 }
  );
  assert.equal(
    parseBingeapiPlayerMessage({ origin: 'other_widget', currentTime: 300, duration: 3600 }, undefined, {
      trustedFrame: true,
    }),
    null
  );
  assert.equal(
    parseBingeapiPlayerMessage({ foo: 'bar' }, undefined, { trustedFrame: true }),
    null
  );
});

test('parseBingeapiPlayerMessage extracts season and episode changes', () => {
  assert.deepEqual(
    parseBingeapiPlayerMessage({
      source: 'bingeapi_player',
      event: 'episode_change',
      info: { season: 1, episode: 6 },
    }),
    { type: 'episode', season: 1, episode: 6 }
  );
  assert.deepEqual(
    parseBingeapiPlayerMessage(
      { event: 'timeupdate', currentTime: 12, duration: 2400, season: 2, episode: 1 },
      undefined,
      { trustedFrame: true }
    ),
    { type: 'time', currentTime: 12, duration: 2400, season: 2, episode: 1 }
  );
  assert.deepEqual(
    parseBingeapiPlayerMessage({ season: 1, episode: 6 }, undefined, { trustedFrame: true }),
    { type: 'episode', season: 1, episode: 6 }
  );
  assert.deepEqual(
    parseBingeapiPlayerMessage({
      source: 'bingeapi_player',
      event: 'next_episode',
      info: null,
    }),
    { type: 'next_episode' }
  );
  assert.deepEqual(
    parseBingeapiPlayerMessage(
      { url: 'https://bingeapi.st/embed/tv/1396/2/3' },
      undefined,
      { trustedFrame: true }
    ),
    { type: 'episode', season: 2, episode: 3 }
  );
  assert.deepEqual(
    parseBingeapiPlayerMessage(
      { event: 'ready', info: { title: 'Breaking Bad S1 E6' } },
      undefined,
      { trustedFrame: true }
    ),
    { type: 'episode', season: 1, episode: 6 }
  );
  assert.deepEqual(
    parseBingeapiPlayerMessage({
      source: 'bingeapi_player',
      event: 'seek',
      info: { currentTime: 2, duration: 2400 },
    }),
    { type: 'time', currentTime: 2, duration: 2400, isSeek: true }
  );
  assert.deepEqual(
    parseBingeapiPlayerMessage({
      source: 'bingeapi_player',
      event: 'serverchange',
      info: 'Server 80',
    }),
    { type: 'serverchange' }
  );
  assert.deepEqual(
    parseBingeapiPlayerMessage({
      source: 'bingeapi_player',
      event: 'autonext',
      info: null,
    }),
    { type: 'next_episode' }
  );
});
