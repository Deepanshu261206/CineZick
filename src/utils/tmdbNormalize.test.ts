import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTmdbImageUrl,
  normalizeTmdbList,
  normalizeTmdbRecord,
  normalizeTmdbSeason,
  parseTmdbEntityId,
} from './tmdbNormalize.ts';

test('buildTmdbImageUrl validates TMDB paths strictly and formats CDN sizes', () => {
  assert.equal(
    buildTmdbImageUrl('/abc123_XYZ-1.jpg', 'w500'),
    '/api/metadata/image/w500/abc123_XYZ-1.jpg'
  );
  assert.equal(
    buildTmdbImageUrl('/backdrop.webp', 'w1280'),
    '/api/metadata/image/w1280/backdrop.webp'
  );
  assert.equal(buildTmdbImageUrl('/../evil.jpg', 'w500'), undefined);
  assert.equal(buildTmdbImageUrl('https://evil.example/a.jpg', 'w500'), undefined);
  assert.equal(buildTmdbImageUrl(null, 'w500'), undefined);
});

test('parseTmdbEntityId parses valid movie and TV identifiers and rejects invalid ones', () => {
  assert.deepEqual(parseTmdbEntityId('tmdb-movie-27205'), {
    mediaType: 'movie',
    numericId: '27205',
  });
  assert.deepEqual(parseTmdbEntityId('tmdb-tv-1396'), {
    mediaType: 'tv',
    numericId: '1396',
  });
  assert.equal(parseTmdbEntityId('Q25188'), null);
  assert.equal(parseTmdbEntityId('tmdb-person-12'), null);
  assert.equal(parseTmdbEntityId('tmdb-movie-abc'), null);
});

test('normalizeTmdbRecord maps movie and TV fields, credits, and attribution accurately', () => {
  const movie = normalizeTmdbRecord(
    {
      id: 27205,
      title: 'Inception',
      overview: 'A thief enters dreams.',
      tagline: 'Your mind is the scene of the crime.',
      release_date: '2010-07-16',
      poster_path: '/poster.jpg',
      backdrop_path: '/backdrop.jpg',
      vote_average: 8.36,
      vote_count: 35000,
      popularity: 112.4,
      runtime: 148,
      original_language: 'en',
      production_countries: [{ name: 'United States' }],
      genres: [
        { id: 878, name: 'Science Fiction' },
        { id: 28, name: 'Action' },
      ],
      credits: {
        crew: [
          { name: 'Christopher Nolan', job: 'Director' },
          { name: 'Someone Else', job: 'Editor' },
        ],
        cast: [
          { name: 'Leonardo DiCaprio', character: 'Dom Cobb', profile_path: '/leo.jpg' },
          { name: 'Joseph Gordon-Levitt', character: 'Arthur' },
        ],
      },
    },
    'movie',
    { trendingRank: 1, trendingDate: '2026-12-19', isEnriched: true }
  );

  assert.ok(movie);
  assert.equal(movie.id, 'tmdb-movie-27205');
  assert.equal(movie.releaseYear, 2010);
  assert.equal(movie.rating, 8.4);
  assert.equal(movie.runtimeMinutes, 148);
  assert.equal(movie.directorOrCreator, 'Christopher Nolan');
  assert.deepEqual(movie.cast, ['Leonardo DiCaprio', 'Joseph Gordon-Levitt']);
  assert.deepEqual(movie.castProfiles, [
    {
      name: 'Leonardo DiCaprio',
      character: 'Dom Cobb',
      profileUrl: '/api/metadata/image/w185/leo.jpg',
    },
    {
      name: 'Joseph Gordon-Levitt',
      character: 'Arthur',
      profileUrl: undefined,
    },
  ]);
  assert.deepEqual(movie.genres, ['Sci-Fi', 'Action']);
  assert.equal(movie.posterUrl, '/api/metadata/image/w500/poster.jpg');
  assert.equal(movie.backdropUrl, '/api/metadata/image/w1280/backdrop.jpg');
  assert.equal(movie.trendingSource, 'TMDB Daily Trending');
  assert.equal(movie.sourceAttribution?.provider, 'tmdb');
  assert.equal(movie.isEnriched, true);

  // Low vote_count omits rating rather than displaying noisy score; seasonList filters specials
  const unrated = normalizeTmdbRecord(
    {
      id: 999,
      name: 'New Show',
      first_air_date: '2026-05-01',
      vote_average: 9.5,
      vote_count: 2,
      number_of_seasons: 2,
      number_of_episodes: 18,
      seasons: [
        { season_number: 0, name: 'Specials', episode_count: 3 },
        { season_number: 2, name: 'Season 2', episode_count: 10 },
        { season_number: 1, name: 'Season 1', episode_count: 8 },
        { season_number: 3, name: 'Upcoming', episode_count: 0 },
      ],
      created_by: [{ name: 'Show Creator' }],
    },
    'tv'
  );
  assert.ok(unrated);
  assert.equal(unrated.type, 'tv');
  assert.equal(unrated.rating, undefined);
  assert.equal(unrated.directorOrCreator, 'Show Creator');
  assert.deepEqual(unrated.seasonList, [
    { seasonNumber: 1, name: 'Season 1', episodeCount: 8 },
    { seasonNumber: 2, name: 'Season 2', episodeCount: 10 },
  ]);
});

test('normalizeTmdbList skips non-media results, requires release year, and deduplicates', () => {
  const list = normalizeTmdbList(
    [
      { id: 1, media_type: 'person', name: 'An Actor' },
      { id: 2, media_type: 'movie', title: 'Alpha', release_date: '2025-01-10', popularity: 80 },
      { id: 2, media_type: 'movie', title: 'Alpha', release_date: '2025-01-10', popularity: 85 },
      { id: 3, media_type: 'tv', name: 'Beta', first_air_date: '2024-03-04', popularity: 70 },
      { id: 4, media_type: 'movie', title: 'No Date Film', popularity: 60 },
    ],
    'movie',
    { assignTrendingRanks: true, trendingDate: '2026-12-19' }
  );

  assert.equal(list.length, 2);
  assert.equal(list[0].id, 'tmdb-movie-2');
  assert.equal(list[1].id, 'tmdb-tv-3');
  assert.equal(list[0].trendingRank, 1);
  assert.equal(list[1].trendingRank, 2);
});

test('normalizeTmdbSeason sorts episodes, proxies valid still paths, and filters invalid entries', () => {
  const payload = normalizeTmdbSeason(
    {
      season_number: 2,
      name: 'Season 2',
      episodes: [
        {
          episode_number: 2,
          name: 'Grilled',
          overview: 'A tense standoff.',
          runtime: 47.6,
          air_date: '2009-03-15',
          still_path: '/ep2_still.jpg',
        },
        {
          episode_number: 0,
          name: 'Invalid zero episode',
        },
        {
          episode_number: 1,
          name: '  ',
          still_path: 'https://evil.example/x.jpg',
        },
      ],
    },
    'tmdb-tv-1396',
    2
  );

  assert.equal(payload.showId, 'tmdb-tv-1396');
  assert.equal(payload.seasonNumber, 2);
  assert.equal(payload.name, 'Season 2');
  assert.equal(payload.episodes.length, 2);
  assert.deepEqual(payload.episodes[0], {
    episodeNumber: 1,
    name: 'Episode 1',
    overview: undefined,
    runtimeMinutes: undefined,
    airDate: undefined,
    stillUrl: undefined,
  });
  assert.deepEqual(payload.episodes[1], {
    episodeNumber: 2,
    name: 'Grilled',
    overview: 'A tense standoff.',
    runtimeMinutes: 48,
    airDate: '2009-03-15',
    stillUrl: '/api/metadata/image/w342/ep2_still.jpg',
  });
});

