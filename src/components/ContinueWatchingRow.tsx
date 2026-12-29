import { ChevronLeft, ChevronRight, Play, X } from 'lucide-react';
import { useRef } from 'react';
import {
  entryToFallbackMediaItem,
  formatContinueWatchingSubtitle,
  type ContinueWatchingEntry,
} from '../utils/continueWatching';
import { PosterArtwork } from './PosterArtwork';

export interface ContinueProgress {
  percent: number;
  label?: string;
}

interface ContinueWatchingRowProps {
  entries: ContinueWatchingEntry[];
  getProgress?: (entry: ContinueWatchingEntry) => ContinueProgress | null;
  onResume: (entry: ContinueWatchingEntry) => void;
  onRemove: (id: string) => void;
  onClearAll: () => void;
}

export function ContinueWatchingRow({
  entries,
  getProgress,
  onResume,
  onRemove,
  onClearAll,
}: ContinueWatchingRowProps) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);

  if (entries.length === 0) {
    return null;
  }

  const scrollByDirection = (direction: 'prev' | 'next') => {
    const el = scrollerRef.current;
    if (!el) return;
    const distance = Math.max(300, Math.round(el.clientWidth * 0.78));
    el.scrollBy({
      left: direction === 'next' ? distance : -distance,
      behavior: 'smooth',
    });
  };

  return (
    <section
      aria-label="Continue Watching"
      className="mx-auto w-full max-w-[1440px] px-5 sm:px-8 lg:px-12"
    >
      <div className="mb-5 flex items-end justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <span aria-hidden="true" className="relative flex h-6 w-1.5 shrink-0 items-center justify-center sm:h-7">
            <span className="absolute -inset-x-1.5 -inset-y-1 rounded-full bg-[#647CFF] opacity-55 blur-[7px]" />
            <span className="relative h-full w-full rounded-full bg-gradient-to-b from-[#647CFF] to-[#9B8AFF]" />
          </span>
          <h2 className="font-[family-name:var(--font-display)] text-xl font-semibold tracking-[-0.015em] text-white sm:text-2xl">
            Continue Watching
          </h2>
        </div>

        <button
          type="button"
          onClick={onClearAll}
          className="text-xs font-medium text-[#989DB0] transition-colors hover:text-white cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#647CFF] rounded-sm"
        >
          Clear All
        </button>
      </div>

      <div className="group/shelf relative">
        {entries.length > 3 && (
          <button
            type="button"
            onClick={() => scrollByDirection('prev')}
            aria-label="Scroll Continue Watching left"
            className="hidden lg:flex absolute -left-4 top-[38%] z-20 h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-[#191B23]/95 border border-[#262936] text-[#F2F3F7] shadow-lg transition-all duration-150 hover:border-[#647CFF] hover:text-white opacity-0 group-hover/shelf:opacity-100 focus-visible:opacity-100 cursor-pointer"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>
        )}

        <div
          ref={scrollerRef}
          className="no-scrollbar flex gap-4 overflow-x-auto overscroll-x-contain pb-2 sm:gap-5"
        >
          {entries.map((entry) => {
            const fallbackItem = entryToFallbackMediaItem(entry);
            const subtitle = formatContinueWatchingSubtitle(entry);
            const progress = getProgress?.(entry) ?? null;
            const progressScale = progress
              ? Math.max(0.03, Math.min(1, progress.percent / 100))
              : null;

            return (
              <div
                key={entry.id}
                className="group relative w-[74vw] max-w-[300px] min-w-[236px] shrink-0 sm:w-[276px] lg:w-[296px] lg:max-w-none"
              >
                <button
                  type="button"
                  onClick={() => onResume(entry)}
                  aria-label={`Continue watching ${entry.title}${entry.type === 'tv' ? ` ${subtitle}` : ''}${progress?.label ? `, ${progress.label}` : ''}`}
                  className="block w-full text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#647CFF] rounded-xl"
                >
                  <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-[#262936] bg-[#191B23] transition-colors duration-200 group-hover:border-[#647CFF]/70">
                    <PosterArtwork item={fallbackItem} variant="backdrop" />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0D0E13]/85 via-[#0D0E13]/15 to-transparent" />

                    {/* Play affordance */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 flex items-center justify-center"
                    >
                      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#101116]/84 border border-white/25 text-white transition-transform duration-200 group-hover:scale-110 group-hover:bg-[#647CFF] group-hover:border-[#647CFF]">
                        <Play className="ml-0.5 h-4 w-4 fill-current" />
                      </span>
                    </div>

                    {/* Watched-progress bar along thumbnail bottom edge */}
                    <div
                      role="progressbar"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={progress ? Math.round(progress.percent) : 0}
                      aria-label={
                        progress?.label
                          ? `${entry.title}: ${progress.label}`
                          : `${entry.title} progress`
                      }
                      className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-[5px] bg-black/70"
                    >
                      <div aria-hidden="true" className="absolute inset-0 bg-white/[0.16]" />
                      {progressScale !== null && (
                        <div
                          className="relative h-full w-full origin-left bg-gradient-to-r from-[#647CFF] via-[#8495FF] to-[#A5B4FF] shadow-[0_0_10px_rgba(100,124,255,0.95)]"
                          style={{ transform: `scaleX(${progressScale})` }}
                        />
                      )}
                    </div>
                  </div>

                  <div className="mt-2.5 flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate font-[family-name:var(--font-display)] text-sm font-semibold text-[#F2F3F7] transition-colors group-hover:text-white">
                        {entry.title}
                      </h3>
                      <p className="mt-0.5 truncate text-xs font-medium text-[#989DB0] tabular-nums">
                        {subtitle}
                      </p>
                    </div>
                  </div>
                </button>

                {/* Subtle remove button */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemove(entry.id);
                  }}
                  aria-label={`Remove ${entry.title} from Continue Watching`}
                  className="absolute right-2.5 top-2.5 flex h-7 w-7 items-center justify-center rounded-full bg-[#101116]/88 border border-white/15 text-[#E5E8F2] transition-colors duration-150 hover:bg-[#191B23] hover:border-[#647CFF] hover:text-white sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>

        {entries.length > 3 && (
          <button
            type="button"
            onClick={() => scrollByDirection('next')}
            aria-label="Scroll Continue Watching right"
            className="hidden lg:flex absolute -right-4 top-[38%] z-20 h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-[#191B23]/95 border border-[#262936] text-[#F2F3F7] shadow-lg transition-all duration-150 hover:border-[#647CFF] hover:text-white opacity-0 group-hover/shelf:opacity-100 focus-visible:opacity-100 cursor-pointer"
          >
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
      </div>
    </section>
  );
}
