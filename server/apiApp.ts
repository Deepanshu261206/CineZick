import express, { type Express, type Request, type Response } from 'express';
import {
  checkVerifyRateLimit,
  clearAdFreeCookie,
  clearFailedVerifyAttempts,
  deriveSigningKey,
  getConfiguredAdFreeCodes,
  hasActiveAdFreeCookie,
  isAllowedMutationRequest,
  matchesAnyCode,
  recordFailedVerifyAttempt,
  setAdFreeCookie,
  signAdFreeToken,
} from './adFree.ts';
import { getMetadataProvider } from './metadata/index.ts';

const VALID_ENTITY_ID_RE = /^tmdb-(?:movie|tv)-\d{1,12}$/i;
const VALID_TV_ENTITY_ID_RE = /^tmdb-tv-\d{1,12}$/i;
const VALID_SEASON_NUM_RE = /^\d{1,3}$/;
const ALLOWED_IMAGE_SIZES = new Set(['w185', 'w342', 'w500', 'w780', 'w1280']);
const SAFE_IMAGE_FILE_RE = /^[a-zA-Z0-9_-]+\.(?:jpg|jpeg|png|webp)$/i;
const TMDB_IMAGE_ORIGIN = 'https://image.tmdb.org/t/p';
const IMAGE_TIMEOUT_MS = 10_000;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB safety cap

/**
 * Shared Express API app used by both the long-running server (server.ts)
 * and the Vercel serverless entrypoint (api/index.ts).
 */
export function createApiApp(): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/metadata/health', (_req: Request, res: Response) => {
    const provider = getMetadataProvider();
    res.json({ ok: true, provider: provider.info });
  });

  app.get('/google6dac354369af452b.html', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.status(200).send('google-site-verification: google6dac354369af452b.html');
  });

  app.get('/sitemap.xml', async (_req: Request, res: Response) => {
    const rawSiteUrl = (process.env.SITE_URL || 'https://cinezick.online').trim().replace(/\/+$/, '');
    const baseUrl = /^https?:\/\//i.test(rawSiteUrl) ? rawSiteUrl : 'https://cinezick.online';
    const today = new Date().toISOString().slice(0, 10);

    const escapeXml = (value: string): string =>
      value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');

    const staticEntries: Array<{ loc: string; changefreq: string; priority: string }> = [
      { loc: `${baseUrl}/`, changefreq: 'daily', priority: '1.0' },
      { loc: `${baseUrl}/movies`, changefreq: 'daily', priority: '0.9' },
      { loc: `${baseUrl}/tv`, changefreq: 'daily', priority: '0.9' },
      ...[
        'trending',
        'top-10',
        'popular-movies',
        'popular-tv',
        'action',
        'thriller',
        'horror',
        'romance',
        'recently-added',
      ].map((categoryId) => ({
        loc: `${baseUrl}/category/${categoryId}`,
        changefreq: 'daily',
        priority: '0.8',
      })),
    ];

    const dynamicEntries: Array<{ loc: string; changefreq: string; priority: string }> = [];
    const seenIds = new Set<string>();

    try {
      const provider = getMetadataProvider();
      const catalog = await provider.getCatalog();
      for (const item of catalog.items) {
        const normalizedId = item.id.trim().toLowerCase();
        if (!VALID_ENTITY_ID_RE.test(normalizedId) || seenIds.has(normalizedId)) {
          continue;
        }
        seenIds.add(normalizedId);
        dynamicEntries.push({
          loc: `${baseUrl}/title/${encodeURIComponent(normalizedId)}`,
          changefreq: 'weekly',
          priority: '0.7',
        });
      }
    } catch {
      // Fall back gracefully to static core/category URLs if metadata provider is unavailable.
    }

    const urlNodes = [...staticEntries, ...dynamicEntries]
      .map(
        (entry) =>
          `  <url>\n    <loc>${escapeXml(entry.loc)}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>${entry.changefreq}</changefreq>\n    <priority>${entry.priority}</priority>\n  </url>`
      )
      .join('\n');

    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlNodes}\n</urlset>\n`;
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=3600');
    res.status(200).send(xml);
  });

  app.get('/api/metadata/catalog', async (req: Request, res: Response) => {
    const provider = getMetadataProvider();
    try {
      const forceRefresh = req.query.refresh === '1';
      const payload = await provider.getCatalog({ forceRefresh });
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.json(payload);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to fetch catalog metadata.';
      res.status(502).json({
        error: message,
        provider: provider.info,
      });
    }
  });

  app.get('/api/metadata/title/:id', async (req: Request, res: Response) => {
    const rawId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    if (!VALID_ENTITY_ID_RE.test(rawId)) {
      res.status(400).json({ error: 'Invalid title identifier.' });
      return;
    }

    const provider = getMetadataProvider();
    try {
      const item = await provider.getTitleById(rawId);
      if (!item) {
        res.status(404).json({ error: 'Title metadata not found.' });
        return;
      }
      res.setHeader('Cache-Control', 'public, max-age=600');
      res.json({ item, provider: provider.info });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to fetch title details.';
      res.status(502).json({ error: message, provider: provider.info });
    }
  });

  app.get('/api/metadata/tv/:id/season/:season', async (req: Request, res: Response) => {
    const rawId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    const rawSeason = typeof req.params.season === 'string' ? req.params.season.trim() : '';
    const seasonNumber = Number(rawSeason);

    if (
      !VALID_TV_ENTITY_ID_RE.test(rawId) ||
      !VALID_SEASON_NUM_RE.test(rawSeason) ||
      !Number.isInteger(seasonNumber) ||
      seasonNumber < 1 ||
      seasonNumber > 200
    ) {
      res.status(400).json({ error: 'Invalid TV show or season identifier.' });
      return;
    }

    const provider = getMetadataProvider();
    try {
      const season = await provider.getSeasonEpisodes(rawId, seasonNumber);
      if (!season) {
        res.status(404).json({ error: 'Season episodes not found.' });
        return;
      }
      res.setHeader('Cache-Control', 'public, max-age=600');
      res.json({ season, provider: provider.info });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to fetch season episodes.';
      res.status(502).json({ error: message, provider: provider.info });
    }
  });

  app.get('/api/metadata/search', async (req: Request, res: Response) => {
    const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (rawQuery.length > 80) {
      res.status(400).json({ error: 'Search query must be 80 characters or fewer.' });
      return;
    }

    const provider = getMetadataProvider();
    try {
      const payload = await provider.searchTitles(rawQuery);
      res.setHeader('Cache-Control', 'public, max-age=180');
      res.json(payload);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to search metadata source.';
      res.status(502).json({ error: message, provider: provider.info });
    }
  });

  // Server-side TMDB image relay so posters/backdrops load reliably even if a user's ISP blocks image.tmdb.org
  app.get('/api/metadata/image/:size/:file', async (req: Request, res: Response) => {
    const size = typeof req.params.size === 'string' ? req.params.size : '';
    const file = typeof req.params.file === 'string' ? req.params.file : '';

    if (!ALLOWED_IMAGE_SIZES.has(size) || !SAFE_IMAGE_FILE_RE.test(file)) {
      res.status(400).json({ error: 'Invalid image request.' });
      return;
    }

    const upstreamUrl = `${TMDB_IMAGE_ORIGIN}/${size}/${file}`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), IMAGE_TIMEOUT_MS);

    try {
      const upstream = await fetch(upstreamUrl, {
        method: 'GET',
        redirect: 'error',
        signal: controller.signal,
      });

      if (!upstream.ok) {
        res.status(upstream.status === 404 ? 404 : 502).end();
        return;
      }

      const contentType = upstream.headers.get('content-type')?.toLowerCase() ?? '';
      if (!contentType.startsWith('image/')) {
        res.status(502).end();
        return;
      }

      const contentLengthHeader = Number(upstream.headers.get('content-length') ?? 0);
      if (Number.isFinite(contentLengthHeader) && contentLengthHeader > MAX_IMAGE_BYTES) {
        res.status(502).end();
        return;
      }

      const arrayBuffer = await upstream.arrayBuffer();
      if (arrayBuffer.byteLength === 0 || arrayBuffer.byteLength > MAX_IMAGE_BYTES) {
        res.status(502).end();
        return;
      }

      res.setHeader('Content-Type', contentType.split(';')[0]);
      res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(Buffer.from(arrayBuffer));
    } catch {
      if (!res.headersSent) {
        res.status(502).end();
      }
    } finally {
      clearTimeout(timeout);
    }
  });

  // Ad-free access code endpoints (secret stays strictly server-side)
  app.get('/api/ad-free/status', (req: Request, res: Response) => {
    const configuredCodes = getConfiguredAdFreeCodes();
    const configured = configuredCodes.length > 0;
    const active = configured && hasActiveAdFreeCookie(req, configuredCodes);
    res.setHeader('Cache-Control', 'no-store');
    res.json({ configured, active });
  });

  app.post('/api/ad-free/verify', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isAllowedMutationRequest(req)) {
      res.status(403).json({ error: 'Request origin is not allowed.' });
      return;
    }

    const configuredCodes = getConfiguredAdFreeCodes();
    if (configuredCodes.length === 0) {
      res.status(503).json({
        error: 'Ad-free access code has not been configured yet.',
        configured: false,
      });
      return;
    }

    const rate = checkVerifyRateLimit(req);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSeconds));
      res.status(429).json({
        error: 'Too many incorrect attempts. Please try again in a few minutes.',
      });
      return;
    }

    const rawCode =
      req.body && typeof (req.body as { code?: unknown }).code === 'string'
        ? (req.body as { code: string }).code
        : '';

    if (!rawCode.trim()) {
      res.status(400).json({ error: 'Please enter an access code.' });
      return;
    }

    if (!matchesAnyCode(rawCode, configuredCodes)) {
      recordFailedVerifyAttempt(req);
      res.status(401).json({ error: 'Invalid code. Please double-check and try again.' });
      return;
    }

    const signingKey = deriveSigningKey(configuredCodes);
    if (!signingKey) {
      res.status(500).json({ error: 'Unable to activate ad-free mode right now.' });
      return;
    }

    clearFailedVerifyAttempts(req);
    setAdFreeCookie(res, signAdFreeToken(signingKey));
    res.json({ ok: true, active: true });
  });

  app.post('/api/ad-free/disable', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isAllowedMutationRequest(req)) {
      res.status(403).json({ error: 'Request origin is not allowed.' });
      return;
    }
    clearAdFreeCookie(res);
    res.json({ ok: true, active: false });
  });

  // Unknown API routes return clean JSON 404
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  return app;
}
