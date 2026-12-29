import { Play } from 'lucide-react';
import { useEffect, useRef, type CSSProperties, type TouchEvent } from 'react';
import type { MediaItem } from '../types/media';
import { hexToRgba } from '../utils/posterPalette';
import { PosterArtwork } from './PosterArtwork';
import { useQuickPeek } from './QuickPeekProvider';

interface MediaCardProps {
  item: MediaItem;
  rank?: number;
  onSelect: (item: MediaItem) => void;
  className?: string;
  style?: CSSProperties;
}

const LONG_PRESS_MS = 450;
const LONG_PRESS_MOVE_PX = 10;

export function MediaCard({ item, rank, onSelect, className = '', style }: MediaCardProps) {
  const quickPeek = useQuickPeek();
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const longPressTriggeredRef = useRef(false);

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    touchStartRef.current = null;
  };

  useEffect(() => clearLongPress, []);

  const handleTouchStart = (event: TouchEvent<HTMLButtonElement>) => {
    if (!quickPeek || event.touches.length !== 1) return;
    const touch = event.touches[0];
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
    longPressTriggeredRef.current = false;
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
    }
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTimerRef.current = null;
      if (buttonRef.current) {
        longPressTriggeredRef.current = true;
        quickPeek.openTouchPeek(item, buttonRef.current);
      }
    }, LONG_PRESS_MS);
  };

  const handleTouchMove = (event: TouchEvent<HTMLButtonElement>) => {
    const start = touchStartRef.current;
    const touch = event.touches[0];
    if (!start || !touch) return;
    if (
      Math.abs(touch.clientX - start.x) > LONG_PRESS_MOVE_PX ||
      Math.abs(touch.clientY - start.y) > LONG_PRESS_MOVE_PX
    ) {
      clearLongPress();
    }
  };

  const rankLabel = typeof rank === 'number' ? String(rank).padStart(2, '0') : null;
  const accent = item.artwork.accentColor || '#647CFF';
  const accessibleLabel = item.releaseYear
    ? `${item.title} (${item.releaseYear}) — View details`
    : `${item.title} — View details`;

  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={() => {
        if (longPressTriggeredRef.current) {
          longPressTriggeredRef.current = false;
          return;
        }
        quickPeek?.cancelHoverPeek();
        onSelect(item);
      }}
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse' && buttonRef.current) {
          quickPeek?.scheduleHoverPeek(item, buttonRef.current);
        }
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === 'mouse') {
          quickPeek?.cancelHoverPeek();
        }
      }}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={clearLongPress}
      onTouchCancel={clearLongPress}
      onContextMenu={(event) => {
        event.preventDefault();
      }}
      onDragStart={(event) => {
        event.preventDefault();
      }}
      aria-label={accessibleLabel}
      style={
        {
          '--card-glow': hexToRgba(accent, 0.42),
          '--card-border-glow': hexToRgba(accent, 0.72),
          ...style,
        } as CSSProperties
      }
      className={`group flex flex-col text-left cursor-pointer select-none [-webkit-touch-callout:none] [-webkit-user-select:none] transition-transform duration-200 active:scale-[0.975] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#647CFF] rounded-2xl ${className}`}
    >
      {/* Poster surface with hover lift, color-matched glow & quick play circle */}
      <div className="pointer-events-none relative aspect-[2/3] w-full overflow-hidden rounded-2xl border border-[#262936]/80 bg-[#191B23] transition-[transform,border-color,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-1.5 group-hover:border-[var(--card-border-glow)] group-hover:shadow-[0_20px_38px_-14px_var(--card-glow)]">
        <div className="h-full w-full transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.06]">
          <PosterArtwork item={item} variant="poster" />
        </div>

        {/* Soft vignette sheen + floating Play button on hover */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0D0E14]/90 via-[#0D0E14]/20 to-transparent opacity-0 transition-opacity duration-250 group-hover:opacity-100"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-1/2 flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 scale-75 items-center justify-center rounded-full border border-white/30 bg-[#101116]/80 text-white shadow-[0_8px_24px_rgba(0,0,0,0.55)] opacity-0 transition-[transform,opacity] duration-250 ease-out group-hover:scale-100 group-hover:opacity-100"
        >
          <Play className="ml-0.5 h-5 w-5 fill-current" />
        </span>

        {typeof item.rating === 'number' && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-2.5 bottom-2.5 inline-flex translate-y-1.5 items-center gap-1 rounded-full border border-white/[0.18] bg-[#101116]/86 px-2.5 py-0.5 text-[11px] font-semibold text-[#F2F3F7] tabular-nums opacity-0 transition-[transform,opacity] duration-250 ease-out group-hover:translate-y-0 group-hover:opacity-100"
          >
            <span className="text-[10px] leading-none">⭐</span>
            <span>{item.rating.toFixed(1)}</span>
          </span>
        )}
      </div>

      {/* Cleaner card metadata aligned evenly across rows */}
      <div className="pointer-events-none mt-3 flex min-w-0 items-baseline gap-2.5 px-0.5">
        {rankLabel && (
          <span className="font-[family-name:var(--font-display)] text-lg font-bold leading-none text-[#647CFF] tabular-nums shrink-0 transition-transform duration-200 group-hover:scale-105">
            {rankLabel}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-[family-name:var(--font-display)] text-[15px] font-semibold leading-snug text-[#F2F3F7] transition-colors duration-200 group-hover:text-white">
            {item.title}
          </h3>
          {(item.releaseYear || typeof item.rating === 'number') && (
            <div className="mt-0.5 flex items-center gap-1.5 truncate text-xs font-medium text-[#989DB0] tabular-nums">
              {item.releaseYear && <span>{item.releaseYear}</span>}
              {typeof item.rating === 'number' && (
                <>
                  {item.releaseYear && (
                    <span aria-hidden="true" className="text-[#5F6477]">
                      ·
                    </span>
                  )}
                  <span className="inline-flex items-center gap-0.5 text-[#D5DAEC]">
                    <span aria-hidden="true" className="text-[10px] leading-none">
                      ⭐
                    </span>
                    <span>{item.rating.toFixed(1)}</span>
                  </span>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </button>
  );
}
