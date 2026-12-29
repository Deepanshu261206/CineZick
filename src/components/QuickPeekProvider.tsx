import { Info, Play, X } from 'lucide-react';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { catalogService } from '../services/catalogService';
import type { MediaItem } from '../types/media';
import { formatRuntimeOrSeasons } from '../utils/catalogFilters';
import { PosterArtwork } from './PosterArtwork';

interface QuickPeekState {
  item: MediaItem;
  mode: 'hover' | 'touch';
  anchorRect: DOMRect;
}

interface QuickPeekContextValue {
  scheduleHoverPeek: (item: MediaItem, element: HTMLElement) => void;
  cancelHoverPeek: () => void;
  openTouchPeek: (item: MediaItem, element: HTMLElement) => void;
}

const QuickPeekContext = createContext<QuickPeekContextValue | null>(null);

export function useQuickPeek() {
  return useContext(QuickPeekContext);
}

interface QuickPeekProviderProps {
  children: ReactNode;
  onSelectItem: (item: MediaItem) => void;
  onWatchNow: (item: MediaItem) => void;
  onEnriched?: (item: MediaItem) => void;
}

const HOVER_DELAY_MS = 480;
const CLOSE_DELAY_MS = 140;
const CARD_WIDTH_PX = 316;
const CARD_HEIGHT_PX = 402;
const VIEWPORT_MARGIN_PX = 16;

function computePopoverStyle(anchor: DOMRect): { left: number; top: number } {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const centerX = anchor.left + anchor.width / 2;
  const centerY = anchor.top + anchor.height / 2;

  let left = centerX - CARD_WIDTH_PX / 2;
  left = Math.max(VIEWPORT_MARGIN_PX, Math.min(vw - CARD_WIDTH_PX - VIEWPORT_MARGIN_PX, left));

  let top = centerY - CARD_HEIGHT_PX / 2;
  top = Math.max(80, Math.min(vh - CARD_HEIGHT_PX - VIEWPORT_MARGIN_PX, top));

  return { left, top };
}

export function QuickPeekProvider({
  children,
  onSelectItem,
  onWatchNow,
  onEnriched,
}: QuickPeekProviderProps) {
  const [peek, setPeek] = useState<QuickPeekState | null>(null);
  const [enriched, setEnriched] = useState<MediaItem | null>(null);

  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const closePeek = useCallback(() => {
    clearTimers();
    setPeek(null);
  }, [clearTimers]);

  const scheduleHoverPeek = useCallback(
    (item: MediaItem, element: HTMLElement) => {
      clearTimers();
      openTimerRef.current = window.setTimeout(() => {
        if (!element.isConnected) return;
        const rect = element.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return;
        setPeek({ item, mode: 'hover', anchorRect: rect });
      }, HOVER_DELAY_MS);
    },
    [clearTimers]
  );

  const cancelHoverPeek = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      setPeek((curr) => (curr?.mode === 'hover' ? null : curr));
    }, CLOSE_DELAY_MS);
  }, []);

  const keepPeekOpen = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const openTouchPeek = useCallback(
    (item: MediaItem, element: HTMLElement) => {
      clearTimers();
      const rect = element.getBoundingClientRect();
      setPeek({ item, mode: 'touch', anchorRect: rect });
      try {
        window.getSelection?.()?.removeAllRanges();
      } catch {
        // Ignore unsupported selection API
      }
      try {
        navigator.vibrate?.(12);
      } catch {
        // Ignore unsupported vibration API
      }
    },
    [clearTimers]
  );

  // Close hover previews immediately when user scrolls or presses Escape
  useEffect(() => {
    if (!peek) return;
    const onScroll = () => {
      if (peek.mode === 'hover') closePeek();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closePeek();
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [peek, closePeek]);

  // Lazily enrich tagline/runtime only when a Quick-Peek actually opens
  useEffect(() => {
    if (!peek) {
      setEnriched(null);
      return;
    }
    const base = peek.item;
    setEnriched(base);
    if (base.isEnriched || !/^tmdb-(?:movie|tv)-\d+$/i.test(base.id)) return;

    let cancelled = false;
    catalogService
      .getTitleById(base.id)
      .then((detailed) => {
        if (!cancelled && detailed) {
          setEnriched(detailed);
          onEnriched?.(detailed);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [peek, onEnriched]);

  useEffect(() => clearTimers, [clearTimers]);

  const contextValue = useMemo(
    () => ({ scheduleHoverPeek, cancelHoverPeek, openTouchPeek }),
    [scheduleHoverPeek, cancelHoverPeek, openTouchPeek]
  );

  const displayItem = peek && enriched?.id === peek.item.id ? enriched : peek?.item ?? null;
  const runtimeLabel = displayItem ? formatRuntimeOrSeasons(displayItem) : null;
  const genres = displayItem
    ? (displayItem.rawGenres?.length ? displayItem.rawGenres : displayItem.genres).slice(0, 3)
    : [];

  return (
    <QuickPeekContext.Provider value={contextValue}>
      {children}
      {peek && displayItem && typeof document !== 'undefined' &&
        createPortal(
          peek.mode === 'touch' ? (
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`Quick preview: ${displayItem.title}`}
              className="fixed inset-0 z-[65] flex items-center justify-center p-5 select-none [-webkit-touch-callout:none] [-webkit-user-select:none] animate-backdrop-in"
              onClick={closePeek}
              onContextMenu={(e) => e.preventDefault()}
            >
              <div className="absolute inset-0 bg-black/72" aria-hidden="true" />
              <div
                onClick={(e) => e.stopPropagation()}
                className="animate-modal-in relative z-10 flex h-[448px] w-full max-w-[360px] flex-col overflow-hidden rounded-3xl border border-white/[0.18] bg-[#141620]/96 shadow-[0_28px_64px_-16px_rgba(0,0,0,0.88),inset_0_1px_0_rgba(255,255,255,0.22)]"
              >
                <div className="relative aspect-video w-full shrink-0 overflow-hidden bg-[#101116]">
                  <PosterArtwork item={displayItem} variant="backdrop" priority />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#141620] via-[#141620]/25 to-transparent" />
                  <button
                    type="button"
                    onClick={closePeek}
                    aria-label="Close preview"
                    className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-[#101116]/75 text-white cursor-pointer"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <div className="flex min-h-0 flex-1 flex-col px-5 pb-5 pt-2">
                  <h3 className="truncate font-[family-name:var(--font-display)] text-xl font-bold leading-tight text-white">
                    {displayItem.title}
                  </h3>

                  <div className="mt-1.5 flex h-[18px] items-center gap-x-2 overflow-hidden whitespace-nowrap text-xs font-medium text-[#B8BDD0] tabular-nums">
                    {displayItem.releaseYear && <span>{displayItem.releaseYear}</span>}
                    {runtimeLabel && (
                      <>
                        <span aria-hidden="true" className="text-white/30">·</span>
                        <span>{runtimeLabel}</span>
                      </>
                    )}
                    {typeof displayItem.rating === 'number' && (
                      <>
                        <span aria-hidden="true" className="text-white/30">·</span>
                        <span className="text-[#DDE2FF]">⭐ {displayItem.rating.toFixed(1)}</span>
                      </>
                    )}
                  </div>

                  <div className="mt-2.5 flex h-[24px] items-center gap-1.5 overflow-hidden whitespace-nowrap">
                    {genres.map((g) => (
                      <span
                        key={g}
                        className="shrink-0 rounded-full border border-white/[0.10] bg-white/[0.06] px-2.5 py-0.5 text-[11px] font-medium text-[#E5E8F2]"
                      >
                        {g}
                      </span>
                    ))}
                  </div>

                  <p className="mt-3 line-clamp-3 flex-none text-xs leading-relaxed text-[#C2C6D6]">
                    {displayItem.synopsis || displayItem.tagline || ''}
                  </p>

                  <div className="mt-auto flex items-center gap-2.5 pt-3">
                    <button
                      type="button"
                      onClick={() => {
                        closePeek();
                        onWatchNow(displayItem);
                      }}
                      className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-full bg-[#647CFF] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#7A8FFF] cursor-pointer"
                    >
                      <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                      <span>Watch Now</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        closePeek();
                        onSelectItem(displayItem);
                      }}
                      className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-white/[0.16] bg-white/[0.08] px-4 text-sm font-medium text-white transition-colors hover:bg-white/[0.14] cursor-pointer"
                    >
                      <Info className="h-4 w-4" aria-hidden="true" />
                      <span>Details</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            (() => {
              const pos = computePopoverStyle(peek.anchorRect);
              return (
                <div
                  role="dialog"
                  aria-label={`Quick preview: ${displayItem.title}`}
                  onPointerEnter={keepPeekOpen}
                  onPointerLeave={cancelHoverPeek}
                  style={{ left: pos.left, top: pos.top, width: CARD_WIDTH_PX, height: CARD_HEIGHT_PX }}
                  className="animate-modal-in fixed z-[55] flex flex-col overflow-hidden rounded-2xl border border-white/[0.20] bg-[#141620]/94 shadow-[0_24px_56px_-14px_rgba(0,0,0,0.88),inset_0_1px_0_rgba(255,255,255,0.24)] backdrop-blur-[10px]"
                >
                  <div
                    className="relative aspect-video w-full shrink-0 cursor-pointer overflow-hidden bg-[#101116]"
                    onClick={() => {
                      closePeek();
                      onSelectItem(displayItem);
                    }}
                  >
                    <PosterArtwork item={displayItem} variant="backdrop" priority />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#141620] via-[#141620]/20 to-transparent" />
                  </div>

                  <div className="flex min-h-0 flex-1 flex-col px-4 pb-4 pt-2">
                    <h3 className="truncate font-[family-name:var(--font-display)] text-base font-bold text-white">
                      {displayItem.title}
                    </h3>

                    <div className="mt-1 flex h-[16px] items-center gap-x-2 overflow-hidden whitespace-nowrap text-[11px] font-medium text-[#B8BDD0] tabular-nums">
                      {displayItem.releaseYear && <span>{displayItem.releaseYear}</span>}
                      {runtimeLabel && (
                        <>
                          <span aria-hidden="true" className="text-white/30">·</span>
                          <span>{runtimeLabel}</span>
                        </>
                      )}
                      {typeof displayItem.rating === 'number' && (
                        <>
                          <span aria-hidden="true" className="text-white/30">·</span>
                          <span className="text-[#DDE2FF]">⭐ {displayItem.rating.toFixed(1)}</span>
                        </>
                      )}
                    </div>

                    <div className="mt-2 flex h-[22px] items-center gap-1.5 overflow-hidden whitespace-nowrap">
                      {genres.map((g) => (
                        <span
                          key={g}
                          className="shrink-0 rounded-full border border-white/[0.10] bg-white/[0.06] px-2 py-0.5 text-[10px] font-medium text-[#E5E8F2]"
                        >
                          {g}
                        </span>
                      ))}
                    </div>

                    <p className="mt-2.5 line-clamp-3 flex-none text-xs leading-relaxed text-[#C2C6D6]">
                      {displayItem.synopsis || displayItem.tagline || ''}
                    </p>

                    <div className="mt-auto flex items-center gap-2 pt-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          closePeek();
                          onWatchNow(displayItem);
                        }}
                        className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full bg-[#647CFF] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#7A8FFF] cursor-pointer"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                        <span>Watch Now</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          closePeek();
                          onSelectItem(displayItem);
                        }}
                        className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full border border-white/[0.16] bg-white/[0.08] px-3.5 text-xs font-medium text-white transition-colors hover:bg-white/[0.14] cursor-pointer"
                      >
                        <Info className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Details</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()
          ),
          document.body
        )}
    </QuickPeekContext.Provider>
  );
}
