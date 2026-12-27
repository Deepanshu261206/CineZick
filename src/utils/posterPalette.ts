export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

const paletteCache = new Map<string, string>();

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;

  if (max === min) return [0, 0, l];

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;

  switch (max) {
    case rn:
      h = (gn - bn) / d + (gn < bn ? 6 : 0);
      break;
    case gn:
      h = (bn - rn) / d + 2;
      break;
    default:
      h = (rn - gn) / d + 4;
      break;
  }

  return [h / 6, s, l];
}

function hslToRgb(h: number, s: number, l: number): RgbColor {
  if (s === 0) {
    const v = Math.round(l * 255);
    return { r: v, g: v, b: v };
  }

  const hue2rgb = (p: number, q: number, t: number): number => {
    let nt = t;
    if (nt < 0) nt += 1;
    if (nt > 1) nt -= 1;
    if (nt < 1 / 6) return p + (q - p) * 6 * nt;
    if (nt < 1 / 2) return q;
    if (nt < 2 / 3) return p + (q - p) * (2 / 3 - nt) * 6;
    return p;
  };

  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;

  return {
    r: Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
    g: Math.round(hue2rgb(p, q, h) * 255),
    b: Math.round(hue2rgb(p, q, h - 1 / 3) * 255),
  };
}

function toHex({ r, g, b }: RgbColor): string {
  const part = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return `#${part(r)}${part(g)}${part(b)}`;
}

/**
 * Pure color selector that picks a refined ambient accent from raw RGBA pixel data.
 * Prefers saturated mid-tone hues and clamps lightness/saturation so the glow blends
 * softly into CineZick's #101116 dark canvas.
 */
export function selectAmbientAccentFromPixels(
  data: Uint8ClampedArray | number[],
  fallbackHex = '#647CFF'
): string {
  const buckets = new Map<number, { count: number; weight: number; r: number; g: number; b: number }>();

  for (let i = 0; i + 3 < data.length; i += 4) {
    const a = data[i + 3];
    if (a < 180) continue;

    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const [, s, l] = rgbToHsl(r, g, b);

    // Skip near-black, near-white, and flat gray pixels
    if (l < 0.14 || l > 0.88 || s < 0.2) continue;

    const bucketKey = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
    const weight = s * (1 - Math.abs(l - 0.52) * 1.15);
    const current = buckets.get(bucketKey);

    if (current) {
      current.count += 1;
      current.weight += weight;
      current.r += r;
      current.g += g;
      current.b += b;
    } else {
      buckets.set(bucketKey, { count: 1, weight, r, g, b });
    }
  }

  let best: { count: number; weight: number; r: number; g: number; b: number } | null = null;
  for (const bucket of buckets.values()) {
    if (!best || bucket.weight > best.weight) {
      best = bucket;
    }
  }

  if (!best) return fallbackHex;

  const avgR = best.r / best.count;
  const avgG = best.g / best.count;
  const avgB = best.b / best.count;
  const [h, s, l] = rgbToHsl(avgR, avgG, avgB);

  const balanced = hslToRgb(h, clamp(s, 0.42, 0.72), clamp(l, 0.44, 0.58));
  return toHex(balanced);
}

/**
 * Extracts a cached ambient glow hex color from a same-origin poster URL.
 */
export async function extractAmbientColorFromImage(
  imageUrl: string | undefined,
  fallbackHex = '#647CFF'
): Promise<string> {
  if (!imageUrl || typeof window === 'undefined' || typeof document === 'undefined') {
    return fallbackHex;
  }

  const cached = paletteCache.get(imageUrl);
  if (cached) return cached;

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';

    img.onload = () => {
      try {
        const size = 24;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          resolve(fallbackHex);
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);
        const color = selectAmbientAccentFromPixels(data, fallbackHex);
        paletteCache.set(imageUrl, color);
        resolve(color);
      } catch {
        resolve(fallbackHex);
      }
    };

    img.onerror = () => resolve(fallbackHex);
    img.src = imageUrl;
  });
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    return `rgba(100, 124, 255, ${alpha})`;
  }
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${clamp(alpha, 0, 1)})`;
}
