import crypto from 'node:crypto';
import type { Request, Response } from 'express';

export const AD_FREE_COOKIE_NAME = 'cz_adfree';
export const AD_FREE_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365; // 1 year
const MAX_CODE_LENGTH = 64;
const MAX_FAILED_ATTEMPTS = 10;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const failedAttemptsByIp = new Map<string, RateLimitEntry>();

/**
 * Parses comma-separated access codes from process.env.AD_FREE_CODE (server-only).
 */
export function parseConfiguredCodes(raw: string | undefined): string[] {
  if (!raw || typeof raw !== 'string') return [];
  return raw
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0 && entry.length <= MAX_CODE_LENGTH);
}

export function getConfiguredAdFreeCodes(): string[] {
  return parseConfiguredCodes(process.env.AD_FREE_CODE);
}

function sha256(value: string): Buffer {
  return crypto.createHash('sha256').update(value, 'utf8').digest();
}

/**
 * Constant-time comparison against one or more configured server-side codes.
 * Case-insensitive trimmed matching avoids accidental phone auto-capitalization lockouts.
 */
export function matchesAnyCode(candidate: string, configuredCodes: string[]): boolean {
  const normalized = candidate.trim().toLowerCase();
  if (!normalized || normalized.length > MAX_CODE_LENGTH || configuredCodes.length === 0) {
    return false;
  }

  const candidateDigest = sha256(normalized);
  let matched = false;
  for (const rawCode of configuredCodes) {
    const expectedDigest = sha256(rawCode.trim().toLowerCase());
    if (crypto.timingSafeEqual(candidateDigest, expectedDigest)) {
      matched = true;
    }
  }
  return matched;
}

/**
 * Derives a deterministic server signing key from AD_FREE_SESSION_SECRET (if set)
 * or the configured AD_FREE_CODE list so tokens survive restarts and auto-revoke
 * immediately whenever AD_FREE_CODE is rotated.
 */
let cachedKeyFingerprint = '';
let cachedSigningKey: Buffer | null = null;

export function deriveSigningKey(
  configuredCodes: string[],
  explicitSecret: string | undefined = process.env.AD_FREE_SESSION_SECRET
): Buffer | null {
  const trimmedSecret = explicitSecret?.trim();
  const fingerprint = trimmedSecret
    ? `s:${trimmedSecret}`
    : configuredCodes.length > 0
      ? `c:${configuredCodes
          .map((c) => c.trim().toLowerCase())
          .sort()
          .join('\n')}`
      : '';

  if (!fingerprint) return null;
  if (cachedSigningKey && cachedKeyFingerprint === fingerprint) {
    return cachedSigningKey;
  }

  const derived = trimmedSecret
    ? sha256(`secret:${trimmedSecret}`)
    : crypto.scryptSync(fingerprint.slice(2), 'cinezick-adfree-v1', 32);

  cachedKeyFingerprint = fingerprint;
  cachedSigningKey = derived;
  return derived;
}

export function signAdFreeToken(signingKey: Buffer, nowMs = Date.now()): string {
  const issuedAt = Math.floor(nowMs / 1000);
  const nonce = crypto.randomBytes(16).toString('base64url');
  const payload = `${issuedAt}.${nonce}`;
  const signature = crypto
    .createHmac('sha256', signingKey)
    .update(payload, 'utf8')
    .digest('base64url');
  return `${payload}.${signature}`;
}

export function verifyAdFreeToken(
  token: string | undefined,
  signingKey: Buffer | null,
  nowMs = Date.now()
): boolean {
  if (!token || !signingKey) return false;
  const parts = token.split('.');
  if (parts.length !== 3) return false;

  const [issuedAtRaw, nonce, providedSig] = parts;
  if (!/^\d{1,12}$/.test(issuedAtRaw) || !nonce || !providedSig) return false;

  const issuedAt = Number(issuedAtRaw);
  const nowSec = Math.floor(nowMs / 1000);
  if (issuedAt > nowSec + 300 || nowSec - issuedAt > AD_FREE_COOKIE_MAX_AGE_SECONDS) {
    return false;
  }

  const payload = `${issuedAtRaw}.${nonce}`;
  const expectedSig = crypto
    .createHmac('sha256', signingKey)
    .update(payload, 'utf8')
    .digest('base64url');

  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  const providedBuf = Buffer.from(providedSig, 'utf8');
  if (expectedBuf.length !== providedBuf.length) return false;

  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

export function parseCookieHeader(header: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!header) return result;
  for (const part of header.split(';')) {
    const eqIndex = part.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex).trim();
    const rawVal = part.slice(eqIndex + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(rawVal);
    } catch {
      result[key] = rawVal;
    }
  }
  return result;
}

export function buildAdFreeCookieHeader(token: string, maxAgeSeconds: number): string {
  const safeValue = encodeURIComponent(token);
  const clampedAge = Math.max(0, Math.floor(maxAgeSeconds));
  const expiresUtc = new Date(Date.now() + clampedAge * 1000).toUTCString();
  return `${AD_FREE_COOKIE_NAME}=${safeValue}; Path=/; Max-Age=${clampedAge}; Expires=${expiresUtc}; HttpOnly; Secure; SameSite=None; Partitioned`;
}

export function setAdFreeCookie(res: Response, token: string): void {
  res.append('Set-Cookie', buildAdFreeCookieHeader(token, AD_FREE_COOKIE_MAX_AGE_SECONDS));
}

export function clearAdFreeCookie(res: Response): void {
  res.append('Set-Cookie', buildAdFreeCookieHeader('', 0));
}

/**
 * Basic CSRF check for cookie-mutating POST endpoints:
 * allows same-origin Origin matching Host/X-Forwarded-Host, or custom X-Requested-With header.
 */
export function isAllowedMutationRequest(req: Request): boolean {
  const xrw = req.get('x-requested-with');
  if (xrw && xrw.toLowerCase() === 'cinezick') {
    return true;
  }

  const origin = req.get('origin');
  if (!origin) return false;

  try {
    const originHost = new URL(origin).host.toLowerCase();
    const forwardedHost = req.get('x-forwarded-host')?.split(',')[0]?.trim().toLowerCase();
    const host = req.get('host')?.trim().toLowerCase();
    return Boolean((forwardedHost && originHost === forwardedHost) || (host && originHost === host));
  } catch {
    return false;
  }
}

function getClientKey(req: Request): string {
  const forwarded = req.get('x-forwarded-for')?.split(',')[0]?.trim();
  return forwarded || req.ip || 'unknown';
}

export function checkVerifyRateLimit(req: Request, nowMs = Date.now()): {
  allowed: boolean;
  retryAfterSeconds: number;
} {
  const key = getClientKey(req);
  const entry = failedAttemptsByIp.get(key);
  if (!entry || nowMs >= entry.resetAt) {
    return { allowed: true, retryAfterSeconds: 0 };
  }
  if (entry.count >= MAX_FAILED_ATTEMPTS) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - nowMs) / 1000)),
    };
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

export function recordFailedVerifyAttempt(req: Request, nowMs = Date.now()): void {
  const key = getClientKey(req);
  const existing = failedAttemptsByIp.get(key);
  if (!existing || nowMs >= existing.resetAt) {
    // Prune stale entries occasionally to bound memory
    if (failedAttemptsByIp.size > 1000) {
      for (const [ip, item] of failedAttemptsByIp) {
        if (nowMs >= item.resetAt) failedAttemptsByIp.delete(ip);
      }
    }
    failedAttemptsByIp.set(key, { count: 1, resetAt: nowMs + RATE_LIMIT_WINDOW_MS });
    return;
  }
  existing.count += 1;
}

export function clearFailedVerifyAttempts(req: Request): void {
  failedAttemptsByIp.delete(getClientKey(req));
}

export function hasActiveAdFreeCookie(
  req: Request,
  configuredCodes: string[] = getConfiguredAdFreeCodes()
): boolean {
  if (configuredCodes.length === 0) return false;
  const cookies = parseCookieHeader(req.get('cookie'));
  const token = cookies[AD_FREE_COOKIE_NAME];
  const signingKey = deriveSigningKey(configuredCodes);
  return verifyAdFreeToken(token, signingKey);
}
