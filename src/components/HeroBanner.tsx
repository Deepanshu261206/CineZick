import { ChevronLeft, ChevronRight, Info, Play } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import type { MediaItem } from '../types/media';
import { formatRuntimeOrSeasons } from '../utils/catalogFilters';
import { extractAmbientColorFromImage, hexToRgba } from '../utils/posterPalette';
import { PosterArtwork } from './PosterArtwork';

interface HeroBannerProps {
  items: MediaItem[];
  resumeMap?: Record<string, { season?: number; episode?: number }>;
  onWatchNow: (item: MediaItem) => void;
  onSelect: (item: MediaItem) => void;
}

const AUTO_ADVANCE_MS = 4000;
const SWIPE_THRESHOLD_PX = 55;
const QUICK_FLICK_PX = 32;
const QUICK_FLICK_MS = 220;

export function HeroBanner({ items, resumeMap, onWatchNow, onSelect }: HeroBannerProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [direction, setDirection] = useState<'next' | 'prev'>('next');
  const [cycleTick, setCycleTick] = useState(0);
  const [dragOffset, setDragOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [slideColors, setSlideColors] = useState<Record<string, string>>({});

  const pointerIdRef = useRef<number | null>(null);
  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const startTimeRef = useRef(0);
  const axisLockedRef = useRef<'x' | 'y' | null>(null);
  const didSwipeRef = useRef(false);

  const count = items.length;
  const resolvedIndex = count > 0 ? activeIndex % count : 0;
  const item = items[resolvedIndex];

  useEffect(() => {
    let cancelled = false;
    for (const slide of items) {
      const sourceUrl = slide.backdropUrl || slide.posterUrl;
      const fallback = slide.artwork.accentColor || '#647CFF';
      if (!sourceUrl) continue;
      void extractAmbientColorFromImage(sourceUrl, fallback).then((hex) => {
        if (!cancelled) {
          setSlideColors((prev) => (prev[slide.id] === hex ? prev : { ...prev, [slide.id]: hex }));
        }
      });
    }
    return () => {
      cancelled = true;
    };
  }, [items]);

  const goTo = useCallback(
    (nextIndex: number, dir?: 'next' | 'prev') => {
      if (count <= 1) return;
      const wrapped = (nextIndex + count) % count;
      setDirection(dir ?? (wrapped >= resolvedIndex ? 'next' : 'prev'));
      setActiveIndex(wrapped);
      // Always restart the 4s countdown and progress animation on manual navigation
      setCycleTick((prev) => prev + 1);
    },
    [count, resolvedIndex]
  );

  const goPrev = useCallback(() => goTo(resolvedIndex - 1, 'prev'), [goTo, resolvedIndex]);
  const goNext = useCallback(() => goTo(resolvedIndex + 1, 'next'), [goTo, resolvedIndex]);

  useEffect(() => {
    if (count <= 1 || isDragging) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const timer = window.setTimeout(() => {
      setDirection('next');
      setActiveIndex((prev) => (prev + 1) % count);
    }, AUTO_ADVANCE_MS);

    return () => window.clearTimeout(timer);
  }, [count, isDragging, resolvedIndex, cycleTick]);

  const handlePointerDown = (event: PointerEvent<HTMLElement>) => {
    if (count <= 1) return;
    // Let buttons and tabs respond cleanly without starting a drag gesture
    const target = event.target as HTMLElement | null;
    if (target?.closest('button, a, [role="tab"]')) {
      return;
    }
    if (event.pointerType === 'mouse' && event.button !== 0) {
      return;
    }

    pointerIdRef.current = event.pointerId;
    startXRef.current = event.clientX;
    startYRef.current = event.clientY;
    startTimeRef.current = Date.now();
    axisLockedRef.current = null;
    didSwipeRef.current = false;
  };

  const handlePointerMove = (event: PointerEvent<HTMLElement>) => {
    if (pointerIdRef.current !== event.pointerId) return;

    const dx = event.clientX - startXRef.current;
    const dy = event.clientY - startYRef.current;

    if (axisLockedRef.current === null) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      axisLockedRef.current = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
      if (axisLockedRef.current === 'x') {
        setIsDragging(true);
        event.currentTarget.setPointerCapture?.(event.pointerId);
      } else {
        // Vertical scroll wins on touchscreens
        pointerIdRef.current = null;
        return;
      }
    }

    if (axisLockedRef.current === 'x') {
      const damped = Math.max(-180, Math.min(180, dx));
      setDragOffset(damped);
    }
  };

  const finishDrag = (event: PointerEvent<HTMLElement>) => {
    if (pointerIdRef.current !== event.pointerId) return;

    const dx = event.clientX - startXRef.current;
    const elapsed = Date.now() - startTimeRef.current;
    const wasHorizontal = axisLockedRef.current === 'x';

    pointerIdRef.current = null;
    axisLockedRef.current = null;
    setIsDragging(false);
    setDragOffset(0);

    if (wasHorizontal) {
      event.currentTarget.releasePointerCapture?.(event.pointerId);
      const isQuickFlick = elapsed <= QUICK_FLICK_MS && Math.abs(dx) >= QUICK_FLICK_PX;
      if (Math.abs(dx) >= SWIPE_THRESHOLD_PX || isQuickFlick) {
        didSwipeRef.current = true;
        if (dx < 0) {
          goNext();
        } else {
          goPrev();
        }
      }
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (count <= 1) return;
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      goPrev();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      goNext();
    }
  };

  if (!item) {
    return null;
  }

  const runtimeLabel = formatRuntimeOrSeasons(item);
  const metaBoxes: { emoji: string; label: string; value: string }[] = [];
  if (item.releaseYear) {
    metaBoxes.push({ emoji: '📅', label: 'Year', value: String(item.releaseYear) });
  }
  if (runtimeLabel) {
    metaBoxes.push({
      emoji: '⏱️',
      label: item.type === 'tv' ? 'Seasons' : 'Duration',
      value: runtimeLabel,
    });
  }
  if (item.contentRating) {
    metaBoxes.push({ emoji: '🎟️', label: 'Content rating', value: item.contentRating });
  }

  const leadText = item.synopsis
    ? item.tagline
      ? `${item.synopsis.split('. ')[0]}. ${item.tagline}`
      : item.synopsis
    : item.tagline;

  const slideAnimClass = direction === 'next' ? 'animate-hero-next' : 'animate-hero-prev';
  const dragOpacity = isDragging ? Math.max(0.45, 1 - Math.abs(dragOffset) / 260) : 1;
  const activeAmbient = slideColors[item.id] || item.artwork.accentColor || '#647CFF';

  return (
    <div className="relative -mt-[76px] sm:-mt-[80px]">
      {/* Ambient color spill bleeding softly below the hero carousel into the Trending row */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 -bottom-28 z-0 h-64 transition-all duration-700"
        style={{
          background: `radial-gradient(ellipse 68% 82% at 28% 35%, ${hexToRgba(
            activeAmbient,
            0.34
          )}, transparent 72%), radial-gradient(ellipse 56% 72% at 78% 45%, ${hexToRgba(
            activeAmbient,
            0.22
          )}, transparent 74%)`,
          filter: 'blur(40px)',
        }}
      />

      <section
        aria-label={`Featured titles carousel: ${item.title}`}
        aria-roledescription="carousel"
        tabIndex={0}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onKeyDown={handleKeyDown}
        className={`group relative z-10 flex h-[616px] w-full items-end overflow-hidden bg-[#101116] touch-pan-y select-none sm:h-[660px] lg:h-[720px] max-h-[100svh] focus-visible:outline-none ${
          count > 1 ? 'cursor-grab active:cursor-grabbing' : ''
        }`}
      >
        {/* Crossfading full-bleed cinematic backdrops with subtle Ken Burns motion & drag parallax */}
        {items.map((slide, idx) => {
          const isCurrent = idx === resolvedIndex;
          return (
            <div
              key={slide.id}
              aria-hidden={!isCurrent}
              className={`absolute inset-0 overflow-hidden transition-opacity duration-700 ease-out ${
                isCurrent ? 'opacity-100' : 'pointer-events-none opacity-0'
              }`}
            >
              <div
                className="h-full w-full"
                style={{
                  transform: isCurrent
                    ? `translate3d(${dragOffset * 0.18}px, 0, 0)`
                    : 'translate3d(0, 0, 0)',
                  transition: isDragging
                    ? 'none'
                    : 'transform 450ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
              >
                <div
                  key={`${slide.id}-${isCurrent ? 'active' : 'idle'}`}
                  className={`h-full w-full ${isCurrent ? 'animate-hero-ken-burns' : ''}`}
                  style={
                    isCurrent && isDragging
                      ? { animationPlayState: 'paused' }
                      : undefined
                  }
                >
                  <PosterArtwork item={slide} variant="backdrop" priority={idx === 0 || isCurrent} />
                </div>
              </div>
            </div>
          );
        })}

        {/* Atmospheric breathing ambient light tinted from the active slide's artwork */}
        <div
          aria-hidden="true"
          className="animate-ambient-drift pointer-events-none absolute inset-0 transition-opacity duration-700"
          style={{
            background: `radial-gradient(ellipse 60% 72% at 22% 82%, ${hexToRgba(
              activeAmbient,
              0.38
            )}, transparent 68%), radial-gradient(ellipse 52% 60% at 84% 26%, ${hexToRgba(
              activeAmbient,
              0.26
            )}, transparent 70%)`,
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-32 transition-all duration-700"
          style={{
            background: `linear-gradient(to bottom, ${hexToRgba(activeAmbient, 0.18)}, transparent)`,
          }}
        />

        {/* Measured scrims for crisp readability */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#101116]/94 via-[#101116]/68 to-[#101116]/18" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#101116] via-[#101116]/34 to-[#101116]/20" />

      {/* Top-left corner label: clean matte blurred badge */}
      <div className="pointer-events-none absolute inset-x-0 top-[88px] z-10 mx-auto max-w-[1440px] px-5 sm:top-[96px] sm:px-8 lg:top-[100px] lg:px-12">
        <div
          key={`badge-${item.id}`}
          className={`inline-flex flex-wrap items-center gap-2 rounded-full border border-white/[0.10] bg-[#101116]/62 px-3.5 py-1.5 text-xs font-medium tracking-[0.04em] backdrop-blur-md ${slideAnimClass}`}
        >
          <span className="text-[#9BA8FF]">
            {item.type === 'tv' ? 'Featured Series' : 'Featured Film'}
          </span>
          {item.genres.length > 0 && (
            <>
              <span aria-hidden="true" className="text-white/35">
                ·
              </span>
              <span className="text-[#E6E9F4]">{item.genres.slice(0, 2).join(' · ')}</span>
            </>
          )}
        </div>
      </div>

      {/* Content */}
      <div className="relative z-10 mx-auto flex w-full max-w-[1440px] flex-col justify-between gap-6 px-5 pb-10 sm:px-8 sm:pb-12 lg:flex-row lg:items-end lg:gap-8 lg:px-12 lg:pb-14">
        <div
          className="max-w-2xl"
          style={{
            transform: `translate3d(${dragOffset * 0.45}px, 0, 0)`,
            opacity: dragOpacity,
            transition: isDragging
              ? 'none'
              : 'transform 400ms cubic-bezier(0.22, 1, 0.36, 1), opacity 300ms ease',
          }}
        >
          <div key={item.id}>
            <h1
              className={`font-[family-name:var(--font-display)] text-[clamp(2.25rem,5vw,4.1rem)] font-bold leading-[1.05] tracking-[-0.025em] text-white line-clamp-2 ${slideAnimClass}`}
              style={{ textWrap: 'balance', animationDelay: '0ms' }}
            >
              {item.title}
            </h1>

            {(metaBoxes.length > 0 || typeof item.rating === 'number') && (
              <div
                className={`mt-4 flex flex-wrap items-center gap-2 text-xs font-medium text-[#E5E8F2] tabular-nums sm:text-[13px] ${slideAnimClass}`}
                style={{ animationDelay: '55ms' }}
              >
                {metaBoxes.map((box) => (
                  <span
                    key={`${box.label}-${box.value}`}
                    aria-label={`${box.label}: ${box.value}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.12] bg-[#191B23]/75 px-3 py-1 backdrop-blur-md"
                  >
                    <span aria-hidden="true" className="text-[13px] leading-none">
                      {box.emoji}
                    </span>
                    <span>{box.value}</span>
                  </span>
                ))}
                {typeof item.rating === 'number' && (
                  <span
                    aria-label={`Rating: ${item.rating.toFixed(1)} out of 10`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#647CFF]/42 bg-[#647CFF]/16 px-3 py-1 font-semibold text-[#D2DAFF] backdrop-blur-md"
                  >
                    <span aria-hidden="true" className="text-[13px] leading-none">
                      ⭐
                    </span>
                    <span>{item.rating.toFixed(1)} / 10</span>
                  </span>
                )}
              </div>
            )}

            {leadText && (
              <p
                className={`mt-5 max-w-[54ch] text-[15px] leading-[1.65] text-[#D0D4E2] line-clamp-3 sm:text-base ${slideAnimClass}`}
                style={{ animationDelay: '105ms' }}
              >
                {leadText}
              </p>
            )}

            <div
              className={`mt-8 flex flex-wrap items-center gap-3 ${slideAnimClass}`}
              style={{ animationDelay: '150ms' }}
            >
              <button
                type="button"
                onClick={() => {
                  if (!didSwipeRef.current) onWatchNow(item);
                }}
                className="inline-flex h-11 items-center gap-2 rounded-full bg-[#647CFF] px-6 text-sm font-semibold text-white transition-all duration-200 hover:bg-[#7A8FFF] hover:shadow-[0_10px_28px_-10px_rgba(100,124,255,0.65)] active:scale-[0.97] cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#647CFF]"
              >
                <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                <span>
                  {(() => {
                    const saved = resumeMap?.[item.id];
                    if (!saved) return 'Watch Now';
                    return item.type === 'tv' && saved.season && saved.episode
                      ? `Resume S${saved.season} E${saved.episode}`
                      : 'Resume';
                  })()}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!didSwipeRef.current) onSelect(item);
                }}
                className="inline-flex h-11 items-center gap-2 rounded-full border border-white/[0.14] bg-[#101116]/65 px-5 text-sm font-semibold text-[#F2F3F7] backdrop-blur-md transition-all duration-200 hover:border-[#647CFF]/60 hover:bg-[#191B23]/88 hover:text-white active:scale-[0.97] cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#647CFF]"
              >
                <Info className="h-4 w-4" aria-hidden="true" />
                <span>View Details</span>
              </button>
            </div>
          </div>
        </div>

        {/* Carousel controls & progress indicators */}
        {count > 1 && (
          <div className="flex items-center gap-4 lg:pb-1">
            <div
              className="flex items-center gap-2"
              role="tablist"
              aria-label="Choose featured movie"
            >
              {items.map((slide, idx) => {
                const isCurrent = idx === resolvedIndex;
                return (
                  <button
                    key={slide.id}
                    type="button"
                    role="tab"
                    aria-selected={isCurrent}
                    aria-label={`Show featured movie ${idx + 1}: ${slide.title}`}
                    onClick={() => goTo(idx)}
                    className={`relative h-1.5 overflow-hidden rounded-full transition-all duration-300 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#647CFF] ${
                      isCurrent
                        ? 'w-11 bg-white/25'
                        : 'w-2.5 bg-white/30 hover:bg-white/55'
                    }`}
                  >
                    {isCurrent && (
                      <span
                        key={`prog-${slide.id}-${resolvedIndex}-${cycleTick}`}
                        aria-hidden="true"
                        className="block h-full w-full rounded-full bg-[#647CFF] animate-hero-progress"
                        style={
                          {
                            '--hero-duration': `${AUTO_ADVANCE_MS}ms`,
                            animationPlayState: isDragging ? 'paused' : 'running',
                          } as CSSProperties
                        }
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={goPrev}
                aria-label="Previous featured movie"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/[0.12] bg-[#101116]/65 text-white backdrop-blur-md transition-all duration-200 hover:border-[#647CFF]/70 hover:bg-[#191B23]/88 active:scale-[0.92] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#647CFF]"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={goNext}
                aria-label="Next featured movie"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/[0.12] bg-[#101116]/65 text-white backdrop-blur-md transition-all duration-200 hover:border-[#647CFF]/70 hover:bg-[#191B23]/88 active:scale-[0.92] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#647CFF]"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>
      </section>
    </div>
  );
}
