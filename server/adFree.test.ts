import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AD_FREE_COOKIE_MAX_AGE_SECONDS,
  AD_FREE_COOKIE_NAME,
  buildAdFreeCookieHeader,
  deriveSigningKey,
  matchesAnyCode,
  parseConfiguredCodes,
  parseCookieHeader,
  signAdFreeToken,
  verifyAdFreeToken,
} from './adFree.ts';

test('parseConfiguredCodes trims and supports multiple comma-separated codes', () => {
  assert.deepEqual(parseConfiguredCodes(undefined), []);
  assert.deepEqual(parseConfiguredCodes('  ,  '), []);
  assert.deepEqual(parseConfiguredCodes(' FAMILY2026 , mom,  dad '), [
    'FAMILY2026',
    'mom',
    'dad',
  ]);
});

test('matchesAnyCode matches case-insensitively with trimming and rejects empty/wrong values', () => {
  const codes = parseConfiguredCodes('FamilyPass, BestFriend');
  assert.equal(matchesAnyCode('familypass', codes), true);
  assert.equal(matchesAnyCode('  BESTFRIEND  ', codes), true);
  assert.equal(matchesAnyCode('wrongcode', codes), false);
  assert.equal(matchesAnyCode('', codes), false);
  assert.equal(matchesAnyCode('familypass', []), false);
});

test('signed tokens verify only with matching key and reject tampering or expiry', () => {
  const now = 1_760_000_000_000;
  const key = deriveSigningKey(['FamilyPass'], undefined);
  assert.ok(key);

  const token = signAdFreeToken(key, now);
  assert.equal(verifyAdFreeToken(token, key, now + 1000), true);

  // Tampered payload
  const tampered = token.replace(/^\d+/, '1');
  assert.equal(verifyAdFreeToken(tampered, key, now + 1000), false);

  // Rotating AD_FREE_CODE invalidates old tokens automatically
  const rotatedKey = deriveSigningKey(['NewFamilyPass'], undefined);
  assert.equal(verifyAdFreeToken(token, rotatedKey, now + 1000), false);

  // Expired token
  assert.equal(
    verifyAdFreeToken(token, key, now + (AD_FREE_COOKIE_MAX_AGE_SECONDS + 10) * 1000),
    false
  );
});

test('cookie serialization sets HttpOnly, Secure, SameSite=None, and Partitioned', () => {
  const header = buildAdFreeCookieHeader('abc.def.ghi', 3600);
  assert.match(header, new RegExp(`^${AD_FREE_COOKIE_NAME}=`));
  assert.match(header, /HttpOnly/);
  assert.match(header, /Secure/);
  assert.match(header, /SameSite=None/);
  assert.match(header, /Partitioned/);

  const parsed = parseCookieHeader(`foo=1; ${AD_FREE_COOKIE_NAME}=abc.def.ghi; bar=2`);
  assert.equal(parsed[AD_FREE_COOKIE_NAME], 'abc.def.ghi');
});
