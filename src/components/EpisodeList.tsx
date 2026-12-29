import { Check, ChevronDown, Play } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { catalogService } from '../services/catalogService';
import type { EpisodeSummary, SeasonSummary } from '../types/media';

import { getPlaybackPercent, type PlaybackProgressRecord } from '../utils/playbackProgress';

interface EpisodeListProps {
  showId: string;
  seasons: SeasonSummary[];
  selectedSeason: number;
  playingSeason: number;
  playingEpisode: number;
  isPlayerOpen: boolean;
  episodeProgressMap?: Record<number, PlaybackProgressRecord>;
  onSelectSeason: (seasonNumber: number) => void;
  onSelectEpisode: (seasonNumber: number, episodeNumber: number) => void;
  onEpisodesLoaded?: (seasonNumber: number, episodes: EpisodeSummary[]) => void;
}

function formatRuntime(minutes?: number): string | null {
  if (!minutes || minutes <= 0) return null;
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

function EpisodeThumbnail({
  episode,
  isActive,
  progressPercent,
}: {
  episode: EpisodeSummary;
  isActive: boolean;
  progressPercent?: number | null;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const showImage = Boolean(episode.stillUrl) && failedUrl !== episode.stillUrl;
  const isLoaded = Boolean(episode.stillUrl) && loadedUrl === episode.stillUrl;

  useEffect(() => {
    const img = imgRef.current;
    if (episode.stillUrl && img && img.complete && img.naturalWidth > 0) {
      setLoadedUrl(episode.stillUrl);
    }
  }, [episode.stillUrl]);

  return (
    <div
      className={`relative aspect-video w-28 shrink-0 overflow-hidden rounded-xl border bg-[#101116] transition-all duration-300 sm:w-40 ${
        isActive
          ? 'border-[#647CFF]/90 shadow-[0_0_24px_-6px_rgba(100,124,255,0.7)] ring-1 ring-[#647CFF]/45'
          : 'border-white/[0.08] group-hover:border-white/[0.22] group-hover:shadow-[0_10px_24px_-12px_rgba(0,0,0,0.8)]'
      }`}
    >
      {showImage ? (
        <>
          {!isLoaded && (
            <div aria-hidden="true" className="skeleton-shimmer absolute inset-0" />
          )}
          <img
            ref={imgRef}
            src={episode.stillUrl}
            alt={`Episode ${episode.episodeNumber}: ${episode.name}`}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onLoad={() => setLoadedUrl(episode.stillUrl ?? null)}
            onError={() => setFailedUrl(episode.stillUrl ?? null)}
            className={`h-full w-full object-cover transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.06] ${
              isLoaded ? 'opacity-100' : 'opacity-0'
            }`}
          />
        </>
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#191B23] to-[#101116] text-xs font-semibold text-[#6E7387] tabular-nums">
          E{episode.episodeNumber}
        </div>
      )}

      <div
        aria-hidden="true"
        className={`absolute inset-0 flex items-center justify-center transition-all duration-200 ${
          isActive
            ? 'bg-[#0E1018]/45 opacity-100'
            : 'bg-[#0E1018]/45 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100'
        }`}
      >
        <span
          className={`flex h-9 w-9 items-center justify-center rounded-full transition-transform duration-200 ${
            isActive
              ? 'scale-100 bg-[#647CFF] text-white shadow-[0_4px_16px_rgba(100,124,255,0.65)]'
              : 'scale-90 border border-white/25 bg-[#101116]/85 text-white group-hover:scale-100'
          }`}
        >
          <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
        </span>
      </div>

      {typeof progressPercent === 'number' && progressPercent > 0 && (
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progressPercent)}
          aria-label={`Episode ${episode.episodeNumber} progress`}
          className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-[5px] bg-black/70"
        >
          <div
            className="h-full w-full origin-left bg-gradient-to-r from-[#647CFF] via-[#8495FF] to-[#A5B4FF] shadow-[0_0_10px_rgba(100,124,255,0.9)]"
            style={{ transform: `scaleX(${Math.max(0.03, Math.min(1, progressPercent / 100))})` }}
          />
        </div>
      )}
    </div>
  );
}

function SeasonDropdown({
  seasons,
  selectedSeason,
  onSelectSeason,
}: {
  seasons: SeasonSummary[];
  selectedSeason: number;
  onSelectSeason: (seasonNumber: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const [alignRight, setAlignRight] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const active = seasons.find((s) => s.seasonNumber === selectedSeason) ?? seasons[0];

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown, { passive: true });
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handleToggle = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next && buttonRef.current) {
        const rect = buttonRef.current.getBoundingClientRect();
        const menuWidth = 216;
        setAlignRight(rect.left + menuWidth > window.innerWidth - 16);
      }
      return next;
    });
  };

  return (
    <div ref={wrapperRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={handleToggle}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Select season"
        className={`inline-flex h-9.5 min-w-[136px] items-center justify-between gap-2.5 rounded-full border px-4 text-xs font-semibold text-white transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#647CFF] ${
          open
            ? 'border-[#647CFF]/80 bg-[#1B1E2A] shadow-[0_0_20px_-8px_rgba(100,124,255,0.65)]'
            : 'border-white/[0.12] bg-[#101116] hover:border-[#647CFF]/60 hover:bg-[#171A24]'
        }`}
      >
        <span className="truncate">{active?.name ?? `Season ${selectedSeason}`}</span>
        <ChevronDown
          aria-hidden="true"
          className={`h-3.5 w-3.5 shrink-0 text-[#989DB0] transition-transform duration-200 ${
            open ? 'rotate-180 text-[#9BA8FF]' : ''
          }`}
        />
      </button>

      {open && (
        <ul
          role="listbox"
          aria-label="Available seasons"
          className={`animate-menu-in absolute z-40 mt-2 max-h-64 min-w-[200px] max-w-[calc(100vw-2.5rem)] overflow-y-auto rounded-2xl border border-white/[0.14] bg-[#161822]/98 p-1.5 shadow-[0_18px_48px_-12px_rgba(0,0,0,0.88)] backdrop-blur-xl ${
            alignRight ? 'right-0' : 'left-0'
          }`}
        >
          {seasons.map((s) => {
            const isSelected = s.seasonNumber === selectedSeason;
            return (
              <li key={s.seasonNumber} role="option" aria-selected={isSelected}>
                <button
                  type="button"
                  onClick={() => {
                    onSelectSeason(s.seasonNumber);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#647CFF]/20 font-semibold text-white'
                      : 'font-medium text-[#CFD3E2] hover:bg-white/[0.07] hover:text-white'
                  }`}
                >
                  <span className="truncate">{s.name}</span>
                  <span className="flex shrink-0 items-center gap-2">
                    <span
                      className={`text-[11px] tabular-nums ${
                        isSelected ? 'text-[#9BA8FF]' : 'text-[#7C8299]'
                      }`}
                    >
                      {s.episodeCount} {s.episodeCount === 1 ? 'ep' : 'eps'}
                    </span>
                    {isSelected && (
                      <Check className="h-3.5 w-3.5 text-[#8FA0FF]" aria-hidden="true" />
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function EpisodeList({
  showId,
  seasons,
  selectedSeason,
  playingSeason,
  playingEpisode,
  isPlayerOpen,
  episodeProgressMap,
  onSelectSeason,
  onSelectEpisode,
  onEpisodesLoaded,
}: EpisodeListProps) {
  const [episodes, setEpisodes] = useState<EpisodeSummary[]>([]);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);

  const requestKey = `${showId}-s${selectedSeason}`;
  const isLoading = loadedKey !== requestKey;

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    catalogService
      .getSeasonEpisodes(showId, selectedSeason, controller.signal)
      .then((payload) => {
        if (cancelled) return;
        const list = payload?.episodes ?? [];
        setEpisodes(list);
        setLoadedKey(requestKey);
        if (list.length > 0) {
          onEpisodesLoaded?.(selectedSeason, list);
        }
      })
      .catch(() => {
        if (cancelled) return;
        setEpisodes([]);
        setLoadedKey(requestKey);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [showId, selectedSeason, requestKey, onEpisodesLoaded]);

  const activeSeasonMeta = seasons.find((s) => s.seasonNumber === selectedSeason);
  const fallbackCount = activeSeasonMeta?.episodeCount ?? 12;

  const displayedEpisodes: EpisodeSummary[] =
    episodes.length > 0
      ? episodes
      : Array.from({ length: Math.min(Math.max(1, fallbackCount), 200) }, (_, idx) => ({
          episodeNumber: idx + 1,
          name: `Episode ${idx + 1}`,
        }));

  const totalSeasonEpisodes = displayedEpisodes.length;
  const countLabel = isLoading
    ? 'Loading episodes...'
    : `${totalSeasonEpisodes} ${totalSeasonEpisodes === 1 ? 'Episode' : 'Episodes'}`;

  return (
    <section
      aria-label="Episodes"
      className="mt-9 w-full min-w-0 rounded-2xl border border-[#262936] bg-[#14161D]"
    >
      {/* Header with custom inbuilt season dropdown (unclipped) */}
      <div className="relative z-20 flex flex-wrap items-center justify-between gap-3 rounded-t-2xl border-b border-[#262936] bg-[#191B23] px-4 py-3.5 sm:px-5">
        <div className="flex items-center gap-3">
          <h2 className="font-[family-name:var(--font-display)] text-base font-semibold text-white">
            Episodes
          </h2>
          <span className="text-xs font-medium tabular-nums text-[#989DB0]">
            {countLabel}
          </span>
        </div>

        <SeasonDropdown
          seasons={seasons}
          selectedSeason={selectedSeason}
          onSelectSeason={onSelectSeason}
        />
      </div>

      {/* Scrollable episode list */}
      {isLoading ? (
        <div
          className="divide-y divide-[#262936]/70 overflow-hidden rounded-b-2xl"
          aria-busy="true"
          aria-label="Loading episodes"
        >
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="flex items-start gap-3.5 px-4 py-3.5 sm:gap-4 sm:px-5">
              <div className="skeleton-shimmer aspect-video w-28 shrink-0 rounded-xl sm:w-40" />
              <div className="flex-1 space-y-2 pt-0.5">
                <div className="skeleton-shimmer h-4 w-2/3 rounded" />
                <div className="skeleton-shimmer h-3 w-28 rounded" />
                <div className="skeleton-shimmer h-3 w-full max-w-md rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <ul
          className="max-h-[500px] divide-y divide-[#262936]/70 overflow-y-auto overflow-x-hidden rounded-b-2xl"
          aria-label={`Season ${selectedSeason} episodes`}
        >
          {displayedEpisodes.map((ep) => {
            const isActive =
              isPlayerOpen &&
              playingSeason === selectedSeason &&
              playingEpisode === ep.episodeNumber;
            const runtimeLabel = formatRuntime(ep.runtimeMinutes);

            return (
              <li
                key={`${selectedSeason}-${ep.episodeNumber}`}
                className={`group flex w-full items-start border-l-2 transition-colors duration-150 ${
                  isActive
                    ? 'border-l-[#647CFF] bg-[#647CFF]/12'
                    : 'border-l-transparent hover:bg-[#1E212B]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectEpisode(selectedSeason, ep.episodeNumber)}
                  aria-current={isActive ? 'true' : undefined}
                  className="flex min-w-0 flex-1 items-start gap-3.5 px-4 py-3.5 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#647CFF] sm:gap-4 sm:px-5"
                >
                  <EpisodeThumbnail
                    episode={ep}
                    isActive={isActive}
                    progressPercent={getPlaybackPercent(
                      episodeProgressMap?.[ep.episodeNumber],
                      ep.runtimeMinutes && ep.runtimeMinutes > 0
                        ? ep.runtimeMinutes * 60
                        : undefined
                    )}
                  />

                  <div className="min-w-0 flex-1 pt-0.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold leading-snug text-white">
                        <span
                          className={`mr-2 tabular-nums ${
                            isActive ? 'text-[#8FA0FF]' : 'text-[#989DB0]'
                          }`}
                        >
                          {ep.episodeNumber}.
                        </span>
                        <span className={isActive ? 'text-white' : 'text-[#F2F3F7]'}>
                          {ep.name}
                        </span>
                      </p>

                      {isActive && (
                        <span className="shrink-0 rounded-full border border-[#647CFF]/45 bg-[#647CFF]/18 px-2 py-0.5 text-[10px] font-semibold tracking-[0.03em] text-[#A8B4FF]">
                          Playing
                        </span>
                      )}
                    </div>

                    {(runtimeLabel || ep.airDate) && (
                      <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-[#989DB0] tabular-nums">
                        {runtimeLabel && <span>{runtimeLabel}</span>}
                        {runtimeLabel && ep.airDate && (
                          <span aria-hidden="true" className="text-[#6E7387]">
                            ·
                          </span>
                        )}
                        {ep.airDate && <span>{ep.airDate}</span>}
                      </p>
                    )}

                    {ep.overview && (
                      <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#B6BAC9]">
                        {ep.overview}
                      </p>
                    )}
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
