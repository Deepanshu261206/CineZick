import assert from 'node:assert/strict';
import test from 'node:test';
import { hexToRgba, selectAmbientAccentFromPixels } from './posterPalette.ts';

test('selectAmbientAccentFromPixels selects dominant saturated hue and ignores gray/dark/white', () => {
  const pixels: number[] = [];
  // Add dark, white, and gray pixels
  for (let i = 0; i < 6; i++) pixels.push(10, 12, 16, 255);
  for (let i = 0; i < 6; i++) pixels.push(245, 246, 250, 255);
  for (let i = 0; i < 6; i++) pixels.push(120, 122, 125, 255);
  // Add saturated amber/orange poster pixels
  for (let i = 0; i < 10; i++) pixels.push(220, 110, 30, 255);

  const color = selectAmbientAccentFromPixels(pixels, '#647CFF');
  assert.match(color, /^#[0-9a-f]{6}$/i);
  const r = parseInt(color.slice(1, 3), 16);
  const b = parseInt(color.slice(5, 7), 16);
  assert.ok(r > b, `Expected warm amber-tinted color with r > b, got ${color}`);
});

test('selectAmbientAccentFromPixels falls back when image is monochrome or transparent', () => {
  const monochrome = [0, 0, 0, 255, 255, 255, 255, 255, 128, 128, 128, 255, 20, 120, 220, 0];
  assert.equal(selectAmbientAccentFromPixels(monochrome, '#647CFF'), '#647CFF');
});

test('hexToRgba formats 3-digit and 6-digit hex colors and falls back safely', () => {
  assert.equal(hexToRgba('#647CFF', 0.25), 'rgba(100, 124, 255, 0.25)');
  assert.equal(hexToRgba('#f0a', 0.5), 'rgba(255, 0, 170, 0.5)');
  assert.equal(hexToRgba('invalid', 0.2), 'rgba(100, 124, 255, 0.2)');
});
