import { useEffect, useRef, useState } from 'react';
import type { MediaItem } from '../types/media';

interface PosterArtworkProps {
  item: MediaItem;
  variant?: 'poster' | 'backdrop';
  className?: string;
  priority?: boolean;
}

function seededOffset(seed: number, step: number): number {
  const x = Math.sin(seed * 12.9898 + step * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function renderMotifShapes(item: MediaItem, isBackdrop: boolean) {
  const { motif, accentColor, glowColor, secondaryColor, seed } = item.artwork;
  const w = isBackdrop ? 160 : 90;
  const h = isBackdrop ? 90 : 120;
  const cx = w * (0.36 + seededOffset(seed, 1) * 0.28);
  const cy = h * (0.34 + seededOffset(seed, 2) * 0.24);

  switch (motif) {
    case 'monolith':
      return (
        <>
          <rect
            x={cx - (isBackdrop ? 11 : 12)}
            y={h * 0.14}
            width={isBackdrop ? 22 : 24}
            height={h * 0.66}
            fill="#0b0d14"
            opacity="0.88"
          />
          <rect
            x={cx - (isBackdrop ? 11 : 12)}
            y={h * 0.14}
            width="1.2"
            height={h * 0.66}
            fill={accentColor}
            opacity="0.8"
          />
          <line x1="0" y1={h * 0.72} x2={w} y2={h * 0.72} stroke={secondaryColor} strokeWidth="0.7" opacity="0.65" />
          <rect x="0" y={h * 0.72} width={w} height={h * 0.28} fill="#080a10" opacity="0.55" />
          <circle cx={cx} cy={h * 0.78} r={isBackdrop ? 1.4 : 1.1} fill="#e8ebff" opacity="0.7" />
        </>
      );

    case 'horizon':
      return (
        <>
          <ellipse cx={cx} cy={h * 0.56} rx={w * 0.58} ry={h * 0.16} fill={accentColor} opacity="0.24" />
          <line x1="0" y1={h * 0.56} x2={w} y2={h * 0.56} stroke={glowColor} strokeWidth="0.85" opacity="0.75" />
          <rect x="0" y={h * 0.56} width={w} height={h * 0.44} fill="#090c14" opacity="0.62" />
          {[0.64, 0.71, 0.8, 0.9].map((ratio, idx) => (
            <line
              key={ratio}
              x1={w * (0.18 + idx * 0.04)}
              y1={h * ratio}
              x2={w * (0.82 - idx * 0.04)}
              y2={h * ratio}
              stroke={accentColor}
              strokeWidth="0.4"
              opacity={0.38 - idx * 0.07}
            />
          ))}
        </>
      );

    case 'aperture':
      return (
        <>
          <circle cx={cx} cy={cy} r={Math.min(w, h) * 0.34} fill="none" stroke={secondaryColor} strokeWidth="0.8" opacity="0.8" />
          <circle cx={cx} cy={cy} r={Math.min(w, h) * 0.24} fill="none" stroke={accentColor} strokeWidth="1" opacity="0.72" />
          <circle cx={cx} cy={cy} r={Math.min(w, h) * 0.14} fill="#090b12" opacity="0.85" />
          <circle cx={cx} cy={cy} r={Math.min(w, h) * 0.06} fill={glowColor} opacity="0.35" />
          <line x1={cx - 26} y1={cy} x2={cx + 26} y2={cy} stroke={accentColor} strokeWidth="0.35" opacity="0.4" />
          <line x1={cx} y1={cy - 26} x2={cx} y2={cy + 26} stroke={accentColor} strokeWidth="0.35" opacity="0.4" />
        </>
      );

    case 'waves':
      return (
        <>
          {[0, 1, 2, 3, 4, 5].map((i) => {
            const y = h * (0.3 + i * 0.09);
            const amp = 4 + i * 1.4 + seededOffset(seed, i + 3) * 4;
            const d = `M 0 ${y} Q ${w * 0.25} ${y - amp} ${w * 0.5} ${y} T ${w} ${y}`;
            return (
              <path
                key={i}
                d={d}
                fill="none"
                stroke={i % 2 === 0 ? accentColor : glowColor}
                strokeWidth={i === 2 ? '1.15' : '0.55'}
                opacity={0.25 + i * 0.08}
              />
            );
          })}
        </>
      );

    case 'orbit':
      return (
        <>
          <ellipse
            cx={cx}
            cy={cy}
            rx={w * 0.44}
            ry={h * 0.14}
            fill="none"
            stroke={accentColor}
            strokeWidth="0.85"
            opacity="0.72"
            transform={`rotate(${-22 + seededOffset(seed, 5) * 44} ${cx} ${cy})`}
          />
          <ellipse
            cx={cx}
            cy={cy}
            rx={w * 0.28}
            ry={h * 0.09}
            fill="none"
            stroke={glowColor}
            strokeWidth="0.55"
            opacity="0.55"
            transform={`rotate(${18 - seededOffset(seed, 6) * 36} ${cx} ${cy})`}
          />
          <circle cx={cx} cy={cy} r={isBackdrop ? 10 : 12} fill="#0a0d16" stroke={accentColor} strokeWidth="0.6" />
          <circle cx={cx + (isBackdrop ? 18 : 16)} cy={cy - 8} r="1.8" fill="#eef1ff" opacity="0.85" />
        </>
      );

    case 'corridor':
      return (
        <>
          <polygon points={`0,0 ${cx - 10},${h * 0.36} ${cx - 10},${h * 0.68} 0,${h}`} fill="#0a0b12" opacity="0.82" />
          <polygon points={`${w},0 ${cx + 10},${h * 0.36} ${cx + 10},${h * 0.68} ${w},${h}`} fill="#0a0b12" opacity="0.82" />
          <rect x={cx - 7} y={h * 0.38} width="14" height={h * 0.28} fill={glowColor} opacity="0.34" />
          <rect x={cx - 3.5} y={h * 0.41} width="7" height={h * 0.22} fill={glowColor} opacity="0.62" />
          <polygon points={`${cx - 10},${h * 0.66} ${cx + 10},${h * 0.66} ${w * 0.78},${h} ${w * 0.22},${h}`} fill={accentColor} opacity="0.16" />
        </>
      );

    case 'rain':
      return (
        <>
          {Array.from({ length: 16 }).map((_, i) => {
            const rx = seededOffset(seed, i * 2) * w;
            const ry = seededOffset(seed, i * 2 + 1) * h * 0.85;
            const len = 10 + seededOffset(seed, i + 40) * 18;
            return (
              <line
                key={i}
                x1={rx}
                y1={ry}
                x2={rx - 1.5}
                y2={ry + len}
                stroke={i % 3 === 0 ? glowColor : accentColor}
                strokeWidth="0.45"
                opacity={0.18 + (i % 4) * 0.08}
              />
            );
          })}
          <circle cx={cx} cy={h * 0.62} r={isBackdrop ? 16 : 15} fill={accentColor} opacity="0.2" />
          <rect x="0" y={h * 0.76} width={w} height={h * 0.24} fill="#08090f" opacity="0.6" />
          <line x1={cx - 14} y1={h * 0.76} x2={cx + 14} y2={h * 0.76} stroke={glowColor} strokeWidth="0.9" opacity="0.7" />
        </>
      );

    case 'prism':
      return (
        <>
          <polygon
            points={`${cx},${h * 0.18} ${cx + (isBackdrop ? 28 : 26)},${h * 0.72} ${cx - (isBackdrop ? 28 : 26)},${h * 0.72}`}
            fill="none"
            stroke={accentColor}
            strokeWidth="0.9"
            opacity="0.7"
          />
          <polygon
            points={`${cx},${h * 0.28} ${cx + (isBackdrop ? 16 : 15)},${h * 0.64} ${cx - (isBackdrop ? 16 : 15)},${h * 0.64}`}
            fill={glowColor}
            opacity="0.16"
          />
          <line x1="0" y1={h * 0.56} x2={cx} y2={h * 0.44} stroke="#dfe4ff" strokeWidth="0.55" opacity="0.5" />
          <line x1={cx} y1={h * 0.44} x2={w} y2={h * 0.36} stroke={accentColor} strokeWidth="0.7" opacity="0.65" />
          <line x1={cx} y1={h * 0.44} x2={w} y2={h * 0.52} stroke={glowColor} strokeWidth="0.65" opacity="0.55" />
        </>
      );

    case 'ridge':
      return (
        <>
          <path
            d={`M 0 ${h * 0.62} L ${w * 0.22} ${h * 0.44} L ${w * 0.42} ${h * 0.55} L ${w * 0.68} ${h * 0.36} L ${w} ${h * 0.58} L ${w} ${h} L 0 ${h} Z`}
            fill="#0b0e17"
            opacity="0.88"
          />
          <path
            d={`M 0 ${h * 0.74} L ${w * 0.28} ${h * 0.6} L ${w * 0.54} ${h * 0.68} L ${w * 0.8} ${h * 0.52} L ${w} ${h * 0.68} L ${w} ${h} L 0 ${h} Z`}
            fill={secondaryColor}
            opacity="0.65"
          />
          <path
            d={`M 0 ${h * 0.62} L ${w * 0.22} ${h * 0.44} L ${w * 0.42} ${h * 0.55} L ${w * 0.68} ${h * 0.36} L ${w} ${h * 0.58}`}
            fill="none"
            stroke={accentColor}
            strokeWidth="0.6"
            opacity="0.6"
          />
        </>
      );

    case 'eclipse':
      return (
        <>
          <circle cx={cx} cy={cy} r={isBackdrop ? 21 : 22} fill={glowColor} opacity="0.24" />
          <circle cx={cx} cy={cy} r={isBackdrop ? 15 : 16} fill="none" stroke={accentColor} strokeWidth="1" opacity="0.72" />
          <circle cx={cx + 2} cy={cy + 1.5} r={isBackdrop ? 14 : 15} fill="#0a0b12" />
        </>
      );

    case 'grid':
      return (
        <>
          {[0.2, 0.35, 0.5, 0.65, 0.8].map((rx) => (
            <line key={`v-${rx}`} x1={w * rx} y1="0" x2={w * rx} y2={h} stroke={secondaryColor} strokeWidth="0.4" opacity="0.6" />
          ))}
          {[0.2, 0.35, 0.5, 0.65, 0.8].map((ry) => (
            <line key={`h-${ry}`} x1="0" y1={h * ry} x2={w} y2={h * ry} stroke={secondaryColor} strokeWidth="0.4" opacity="0.6" />
          ))}
          <rect
            x={w * 0.2}
            y={h * 0.35}
            width={w * 0.3}
            height={h * 0.15}
            fill={accentColor}
            opacity="0.28"
          />
          <rect
            x={w * 0.5}
            y={h * 0.5}
            width={w * 0.15}
            height={h * 0.15}
            fill={glowColor}
            opacity="0.42"
          />
        </>
      );

    case 'mirror':
    default:
      return (
        <>
          <line x1={cx} y1={h * 0.14} x2={cx} y2={h * 0.86} stroke={accentColor} strokeWidth="0.7" opacity="0.65" />
          <rect x={cx - 18} y={h * 0.26} width="14" height={h * 0.48} fill={secondaryColor} opacity="0.5" />
          <rect x={cx + 4} y={h * 0.26} width="14" height={h * 0.48} fill={glowColor} opacity="0.2" />
          <line x1="0" y1={h * 0.5} x2={w} y2={h * 0.5} stroke="#dfe4ff" strokeWidth="0.3" opacity="0.25" />
        </>
      );
  }
}

export function PosterArtwork({
  item,
  variant = 'poster',
  className = '',
  priority = false,
}: PosterArtworkProps) {
  const isBackdrop = variant === 'backdrop';
  const sourceUrl = isBackdrop ? item.backdropUrl || item.posterUrl : item.posterUrl;
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    const img = imgRef.current;
    if (sourceUrl && img && img.complete && img.naturalWidth > 0) {
      setLoadedUrl(sourceUrl);
    }
  }, [sourceUrl]);

  const hasValidSource = Boolean(sourceUrl) && failedUrl !== sourceUrl;
  const isLoaded = Boolean(sourceUrl) && loadedUrl === sourceUrl;
  const gradId = `art-${item.id}-${variant}`;
  const glowId = `glow-${item.id}-${variant}`;
  const viewBox = isBackdrop ? '0 0 160 90' : '0 0 90 120';

  const { baseColor, secondaryColor, accentColor, glowColor, seed } = item.artwork;
  const glowX = 28 + seededOffset(seed, 10) * 44;
  const glowY = 22 + seededOffset(seed, 11) * 40;

  if (hasValidSource && sourceUrl) {
    return (
      <div
        className={`relative h-full w-full overflow-hidden bg-[#171922] ${className}`}
        style={{ backgroundColor: isLoaded ? baseColor : undefined }}
      >
        {/* Persistent shimmer layer prevents blank frames and layout shift while loading */}
        {!isLoaded && (
          <div
            aria-hidden="true"
            className="skeleton-shimmer absolute inset-0"
          />
        )}
        <img
          ref={imgRef}
          key={sourceUrl}
          src={sourceUrl}
          alt={`${item.title} ${isBackdrop ? 'backdrop' : 'poster'}`}
          referrerPolicy="no-referrer"
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          draggable={false}
          fetchPriority={priority && isBackdrop ? 'high' : undefined}
          onLoad={() => setLoadedUrl(sourceUrl)}
          onError={() => setFailedUrl(sourceUrl)}
          className={`h-full w-full select-none [-webkit-touch-callout:none] [-webkit-user-drag:none] object-cover transition-opacity duration-350 ease-out ${
            isLoaded ? 'opacity-100' : 'opacity-0'
          } ${isBackdrop ? 'object-center scale-[1.03]' : 'object-[center_20%]'}`}
        />
      </div>
    );
  }

  const titleLength = item.title.length;
  const titleSizeClass =
    titleLength > 34
      ? 'text-[12px] leading-[1.22]'
      : titleLength > 20
        ? 'text-[14px] leading-[1.2]'
        : 'text-[16px] leading-[1.16]';

  return (
    <div
      className={`relative h-full w-full overflow-hidden ${className}`}
      style={{ backgroundColor: baseColor }}
      role="img"
      aria-label={`${item.title} poster`}
    >
      <svg
        viewBox={viewBox}
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full block"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={secondaryColor} stopOpacity="0.95" />
            <stop offset="55%" stopColor={baseColor} stopOpacity="1" />
            <stop offset="100%" stopColor="#090a0f" stopOpacity="1" />
          </linearGradient>
          <radialGradient id={glowId} cx={`${glowX}%`} cy={`${glowY}%`} r="68%">
            <stop offset="0%" stopColor={glowColor} stopOpacity="0.3" />
            <stop offset="48%" stopColor={accentColor} stopOpacity="0.12" />
            <stop offset="100%" stopColor={baseColor} stopOpacity="0" />
          </radialGradient>
        </defs>

        <rect width="100%" height="100%" fill={`url(#${gradId})`} />
        <rect width="100%" height="100%" fill={`url(#${glowId})`} />
        {renderMotifShapes(item, isBackdrop)}
      </svg>

      {/* Scrim + architectural matte frame */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0b0d13]/92 via-[#0b0d13]/36 to-[#0b0d13]/45" />
      <div className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-white/[0.06]" />

      {/* Consistent typographic fallback poster using the actual movie/series title */}
      {!isBackdrop && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex flex-col justify-between p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#C7CBD9]/75">
              {item.type === 'tv' ? 'Series' : 'Film'}
            </span>
            {item.releaseYear && (
              <span className="text-[10px] font-medium tabular-nums text-[#C7CBD9]/70">
                {item.releaseYear}
              </span>
            )}
          </div>

          <div>
            <div
              className="mb-2.5 h-[2px] w-7 rounded-full"
              style={{ backgroundColor: accentColor, opacity: 0.85 }}
            />
            <p
              className={`font-[family-name:var(--font-display)] font-bold tracking-[-0.02em] text-[#F2F3F7] line-clamp-3 ${titleSizeClass}`}
              style={{ textWrap: 'balance' }}
            >
              {item.title}
            </p>
            {item.genres[0] && (
              <p className="mt-1.5 text-[10px] font-medium tracking-[0.06em] text-[#989DB0]">
                {item.genres[0]}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
