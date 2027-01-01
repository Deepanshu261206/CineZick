import assert from 'node:assert/strict';
import test from 'node:test';
import type { MediaItem } from '../types/media.ts';
import { buildRouteSeo, truncateDescription } from './seo.ts';

const sampleTvShow: MediaItem = {
  id: 'tmdb-tv-1396',
  title: 'Breaking Bad',
  type: 'tv',
  releaseYear: 2008,
  releaseDate: '2008-01-20',
  rating: 9.0,
  seasons: 5,
  episodes: 62,
  genres: ['Drama', 'Crime'],
  rawGenres: ['Drama', 'Crime'],
  synopsis:
    'A chemistry teacher diagnosed with inoperable lung cancer turns to manufacturing and selling methamphetamine with a former student.',
  directorOrCreator: 'Vince Gilligan',
  cast: ['Bryan Cranston', 'Aaron Paul'],
  posterUrl: '/api/metadata/image/w500/ztkUQFLlC19CCMYHW9o1zWhJRNq.jpg',
  backdropUrl: '/api/metadata/image/w1280/gc8PfyTqzqltKPW3X0cIVUGmagz.jpg',
  artwork: {
    motif: 'horizon',
    baseColor: '#101116',
    secondaryColor: '#1a1d2a',
    accentColor: '#647cff',
    glowColor: '#647cff',
    seed: 1,
  },
  popularityScore: 100,
};

test('buildRouteSeo returns branded homepage metadata and canonical URL', () => {
  const seo = buildRouteSeo({ kind: 'home' }, { origin: 'https://cinezick.online/' });
  assert.equal(seo.canonicalUrl, 'https://cinezick.online/');
  assert.equal(seo.ogType, 'website');
  assert.equal(seo.ogImage, 'https://cinezick.online/og-image.jpg');
  assert.match(seo.title, /CineZick/);
  assert.ok(seo.description.length >= 120 && seo.description.length <= 160);
  assert.equal(seo.jsonLd, null);
});

test('buildRouteSeo canonicalizes TV episode URLs and emits TVSeries JSON-LD', () => {
  const seo = buildRouteSeo(
    { kind: 'detail', itemId: 'tmdb-tv-1396', autoPlay: true, initialSeason: 3, initialEpisode: 8 },
    { origin: 'https://cinezick.online', item: sampleTvShow, isPlaying: true, season: 3, episode: 8 }
  );

  assert.equal(seo.canonicalUrl, 'https://cinezick.online/title/tmdb-tv-1396');
  assert.equal(seo.ogType, 'video.tv_show');
  assert.equal(seo.title, 'Breaking Bad · S3 E8 — CineZick');
  assert.equal(seo.ogImage, 'https://cinezick.online/api/metadata/image/w1280/gc8PfyTqzqltKPW3X0cIVUGmagz.jpg');
  assert.ok(seo.jsonLd);
  assert.equal(seo.jsonLd['@type'], 'TVSeries');
  assert.equal(seo.jsonLd.name, 'Breaking Bad');
  assert.equal(seo.jsonLd.numberOfSeasons, 5);
  assert.equal(seo.jsonLd.numberOfEpisodes, 62);
});

test('buildRouteSeo marks not-found detail routes as noindex', () => {
  const seo = buildRouteSeo(
    { kind: 'detail', itemId: 'tmdb-movie-99999999' },
    { origin: 'https://cinezick.online', notFound: true }
  );
  assert.equal(seo.robots, 'noindex, follow');
  assert.equal(seo.jsonLd, null);
});

test('truncateDescription keeps descriptions concise at word boundaries', () => {
  const longText =
    'A sprawling science fiction epic following explorers across uncharted galaxies as they search for a new home while unraveling ancient mysteries buried beneath distant stars.';
  const result = truncateDescription(longText, 120);
  assert.ok(result.length <= 120);
  assert.ok(result.endsWith('…'));
});
