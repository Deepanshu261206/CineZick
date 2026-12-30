import { ArrowLeft, Check, ExternalLink, Play, Share2, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { catalogService } from '../services/catalogService';
import type { CastMember, CategorySection, EpisodeSummary, MediaItem } from '../types/media';
import { formatRuntimeOrSeasons, getRelatedTitles } from '../utils/catalogFilters';
import {
  getAvailableSeasons,
  getEmbedTargetForItem,
} from '../utils/bingeapiPlayer';
import { getLanguageDisplay } from '../utils/languageDisplay';
import { extractAmbientColorFromImage, hexToRgba } from '../utils/posterPalette';
import { CastStrip } from './CastStrip';
import { CategoryRow } from './CategoryRow';
import { EmbedPlayer } from './EmbedPlayer';
import { EpisodeList } from './EpisodeList';
import { usePlaybackProgress } from '../hooks/usePlaybackProgress';
import { type PlaybackProgressRecord } from '../utils/playbackProgress';
import { PosterArtwork } from './PosterArtwork';

interface MediaDetailViewProps {
  item: MediaItem;
  allItems: MediaItem[];
  initialOpenPlayer?: boolean;
  initialSeason?: number;
  initialEpisode?: number;
  resumeEntry?: { season?: number; episode?: number } | null;
  onBack: () => void;
  onSelectItem: (item: MediaItem) => void;
  onSelectGenre?: (genreLabel: string, mediaType: MediaItem['type']) => void;
  onSearchQuery?: (query: string) => void;
  onEnriched?: (item: MediaItem) => void;
  onWatchProgress?: (
    item: MediaItem,
    progress?: {
      season?: number;
      episode?: number;
      episodeName?: string;
      totalEpisodes?: number;
      seasonEpisodeCount?: number;
    }
  ) => void;
  onEpisodeNameResolved?: (
    showId: string,
    season: number,
    episode: number,
    episodeName: string
  ) => void;
}

export function MediaDetailView({
  item,
  allItems,
  initialOpenPlayer = false,
  initialSeason,
  initialEpisode,
  resumeEntry,
  onBack,
  onSelectItem,
  onSelectGenre,
  onSearchQuery,
  onEnriched,
  onWatchProgress,
  onEpisodeNameResolved,
}: MediaDetailViewProps) {
  const defaultStartSeason = initialOpenPlayer
    ? (initialSeason ?? resumeEntry?.season ?? 1)
    : (resumeEntry?.season ?? initialSeason ?? 1);
  const defaultStartEpisode = initialOpenPlayer
    ? (initialEpisode ?? resumeEntry?.episode ?? 1)
    : (resumeEntry?.episode ?? initialEpisode ?? 1);

  const [enrichedItem, setEnrichedItem] = useState<MediaItem>(item);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [playerOpen, setPlayerOpen] = useState(initialOpenPlayer);
  const [shareCopied, setShareCopied] = useState(false);
  const [selectedSeason, setSelectedSeason] = useState(defaultStartSeason);
  const [playingSeason, setPlayingSeason] = useState(defaultStartSeason);
  const [playingEpisode, setPlayingEpisode] = useState(defaultStartEpisode);
  const [episodeMap, setEpisodeMap] = useState<Record<number, EpisodeSummary[]>>({});
  const [ambientColor, setAmbientColor] = useState<string>(
    item.artwork.accentColor || '#647CFF'
  );
  const [ambientReady, setAmbientReady] = useState(false);
  const { progressMap, saveProgress } = usePlaybackProgress();
  const playerContainerRef = useRef<HTMLDivElement | null>(null);
  const shareTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setPlayerOpen(initialOpenPlayer);
    setShareCopied(false);
    setSelectedSeason(defaultStartSeason);
    setPlayingSeason(defaultStartSeason);
    setPlayingEpisode(defaultStartEpisode);
    setEpisodeMap({});
  }, [item.id, initialOpenPlayer, defaultStartSeason, defaultStartEpisode]);

  useEffect(() => {
    return () => {
      if (shareTimerRef.current !== null) {
        window.clearTimeout(shareTimerRef.current);
      }
    };
  }, []);

  const current = enrichedItem.id === item.id ? enrichedItem : item;

  // Derive a soft ambient tint from the title's poster artwork
  useEffect(() => {
    const fallback = current.artwork.accentColor || '#647CFF';
    const sourceUrl = current.posterUrl || current.backdropUrl;
    let cancelled = false;
    setAmbientColor(fallback);
    setAmbientReady(false);

    void extractAmbientColorFromImage(sourceUrl, fallback).then((hex) => {
      if (!cancelled) {
        setAmbientColor(hex);
        setAmbientReady(true);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [current.id, current.posterUrl, current.backdropUrl, current.artwork.accentColor]);

  const handleEpisodesLoaded = useCallback(
    (seasonNumber: number, episodes: EpisodeSummary[]) => {
      setEpisodeMap((prev) => {
        if (prev[seasonNumber] === episodes) return prev;
        return { ...prev, [seasonNumber]: episodes };
      });
      if (playerOpen && seasonNumber === playingSeason) {
        const match = episodes.find((ep) => ep.episodeNumber === playingEpisode);
        if (match?.name) {
          onEpisodeNameResolved?.(item.id, seasonNumber, playingEpisode, match.name);
        }
      }
    },
    [item.id, onEpisodeNameResolved, playerOpen, playingEpisode, playingSeason]
  );

  const handleSelectEpisode = useCallback(
    (nextSeason: number, nextEpisode: number, shouldScroll = true) => {
      const nextEpName = episodeMap[nextSeason]?.find(
        (ep) => ep.episodeNumber === nextEpisode
      )?.name;
      const seasonCount =
        episodeMap[nextSeason]?.length ??
        current.seasonList?.find((s) => s.seasonNumber === nextSeason)?.episodeCount;
      setSelectedSeason(nextSeason);
      setPlayingSeason(nextSeason);
      setPlayingEpisode(nextEpisode);
      setPlayerOpen(true);
      onWatchProgress?.(current, {
        season: nextSeason,
        episode: nextEpisode,
        episodeName: nextEpName,
        totalEpisodes: current.episodes,
        seasonEpisodeCount: seasonCount,
      });
      if (shouldScroll) {
        requestAnimationFrame(() => {
          playerContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        });
      }
    },
    [current, episodeMap, onWatchProgress]
  );

  const handlePlayerEpisodeChange = useCallback(
    (nextSeason: number, nextEpisode: number, options?: { fromIframe?: boolean }) => {
      handleSelectEpisode(nextSeason, nextEpisode, !options?.fromIframe);
    },
    [handleSelectEpisode]
  );

  useEffect(() => {
    if (playerOpen && playerContainerRef.current) {
      playerContainerRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [playerOpen]);

  useEffect(() => {
    setEnrichedItem(item);
    const isFetchableId = /^tmdb-(?:movie|tv)-\d+$/i.test(item.id);
    if (item.isEnriched || !isFetchableId) {
      setLoadingDetails(false);
      return;
    }

    let cancelled = false;
    setLoadingDetails(true);
    catalogService
      .getTitleById(item.id)
      .then((detailed) => {
        if (!cancelled && detailed) {
          setEnrichedItem(detailed);
          onEnriched?.(detailed);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingDetails(false);
      });

    return () => {
      cancelled = true;
    };
  }, [item, onEnriched]);

  const handleShare = useCallback(async () => {
    const shareUrl = `${window.location.origin}/title/${encodeURIComponent(current.id.toLowerCase())}`;
    const shareTitle = current.releaseYear
      ? `${current.title} (${current.releaseYear})`
      : current.title;
    const shareText = `Check out ${shareTitle} on CineZick`;

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: shareTitle, text: shareText, url: shareUrl });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        // Fall through to clipboard copy when Web Share fails or is unsupported
      }
    }

    let copied = false;
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(shareUrl);
        copied = true;
      } catch {
        copied = false;
      }
    }

    if (!copied) {
      try {
        const input = document.createElement('textarea');
        input.value = shareUrl;
        input.setAttribute('readonly', '');
        input.style.position = 'fixed';
        input.style.opacity = '0';
        document.body.appendChild(input);
        input.select();
        copied = document.execCommand('copy');
        document.body.removeChild(input);
      } catch {
        copied = false;
      }
    }

    if (copied) {
      setShareCopied(true);
      if (shareTimerRef.current !== null) {
        window.clearTimeout(shareTimerRef.current);
      }
      shareTimerRef.current = window.setTimeout(() => {
        setShareCopied(false);
      }, 2200);
    }
  }, [current.id, current.releaseYear, current.title]);

  const canStream = getEmbedTargetForItem(current) !== null;
  const seasons = useMemo(
    () => (current.type === 'tv' ? getAvailableSeasons(current) : []),
    [current]
  );
  const defaultSeason = seasons[0]?.seasonNumber ?? 1;
  const resolvedSelectedSeason = seasons.some((s) => s.seasonNumber === selectedSeason)
    ? selectedSeason
    : defaultSeason;
  const resolvedPlayingSeason = seasons.some((s) => s.seasonNumber === playingSeason)
    ? playingSeason
    : defaultSeason;
  const activeEpisodeMeta =
    current.type === 'tv'
      ? episodeMap[resolvedPlayingSeason]?.find((ep) => ep.episodeNumber === playingEpisode)
      : undefined;
  const activeEpisodeName = activeEpisodeMeta?.name;
  const fallbackDurationSeconds =
    current.type === 'tv'
      ? (activeEpisodeMeta?.runtimeMinutes && activeEpisodeMeta.runtimeMinutes > 0
          ? activeEpisodeMeta.runtimeMinutes
          : current.runtimeMinutes && current.runtimeMinutes > 0
            ? current.runtimeMinutes
            : 0) * 60 || undefined
      : current.runtimeMinutes && current.runtimeMinutes > 0
        ? current.runtimeMinutes * 60
        : undefined;
  const seasonEpisodeProgressMap = useMemo(() => {
    if (current.type !== 'tv') return undefined;
    const prefix = `${current.id}:S${resolvedSelectedSeason}E`;
    const map: Record<number, PlaybackProgressRecord> = {};
    for (const [key, record] of Object.entries(progressMap)) {
      if (!key.startsWith(prefix)) continue;
      const epNum = Number(key.slice(prefix.length));
      if (Number.isInteger(epNum) && epNum >= 1) {
        map[epNum] = record;
      }
    }
    return map;
  }, [current.id, current.type, progressMap, resolvedSelectedSeason]);
  const handlePlayerProgress = useCallback(
    (update: { currentTime: number; duration: number; completed?: boolean }) => {
      if (current.type === 'tv') {
        saveProgress(current.id, {
          season: resolvedPlayingSeason,
          episode: playingEpisode,
          currentTime: update.currentTime,
          duration: update.duration,
          completed: update.completed,
        });
      } else {
        saveProgress(current.id, {
          currentTime: update.currentTime,
          duration: update.duration,
          completed: update.completed,
        });
      }
    },
    [current.id, current.type, playingEpisode, resolvedPlayingSeason, saveProgress]
  );
  const runtimeLabel = formatRuntimeOrSeasons(current);
  const related = getRelatedTitles(allItems, current, 8);
  const relatedSection: CategorySection = {
    id: 'trending',
    title: 'More Like This',
    description: '',
    items: related,
  };

  const metadataFacts: { emoji: string; label: string; value: string }[] = [];
  if (current.releaseDate) {
    metadataFacts.push({ emoji: '📅', label: 'Release date', value: current.releaseDate });
  } else if (current.releaseYear) {
    metadataFacts.push({ emoji: '📅', label: 'Release year', value: String(current.releaseYear) });
  }
  if (runtimeLabel) {
    metadataFacts.push({
      emoji: '⏱️',
      label: current.type === 'tv' ? 'Seasons' : 'Duration',
      value: runtimeLabel,
    });
  }
  if (current.type === 'tv' && current.episodes) {
    metadataFacts.push({
      emoji: '🎬',
      label: 'Episodes',
      value: `${current.episodes} Episodes`,
    });
  }
  if (current.contentRating) {
    metadataFacts.push({ emoji: '🎟️', label: 'Content rating', value: current.contentRating });
  }

  const displayedGenres =
    current.rawGenres && current.rawGenres.length > 0
      ? current.rawGenres.slice(0, 6)
      : current.genres;

  const languageInfo = getLanguageDisplay(current.language);
  const castMembers: CastMember[] =
    current.castProfiles && current.castProfiles.length > 0
      ? current.castProfiles
      : current.cast.map((name) => ({ name }));

  return (
    <article className="relative -mt-[76px] overflow-x-clip pb-10 animate-view-in sm:-mt-[80px]">
      {/* Poster-derived atmospheric glow across the upper detail view (smooth radial fade, zero blur cost) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-0 overflow-hidden"
        style={{ contain: 'strict' }}
      >
        <div
          className="animate-ambient-drift absolute inset-x-0 top-0 h-[82vh] min-h-[540px] transition-opacity duration-700"
          style={{
            opacity: ambientReady ? 1 : 0.55,
            background: `radial-gradient(ellipse 84% 72% at 16% 18%, ${hexToRgba(
              ambientColor,
              0.48
            )}, transparent 68%), radial-gradient(ellipse 70% 62% at 86% 14%, ${hexToRgba(
              ambientColor,
              0.36
            )}, transparent 70%), radial-gradient(ellipse 60% 48% at 50% 42%, ${hexToRgba(
              ambientColor,
              0.18
            )}, transparent 72%)`,
          }}
        />
      </div>

      {/* Zero-height sticky back button floating cleanly below the navbar without pushing backdrop down */}
      <div className="pointer-events-none sticky top-[76px] z-30 h-0 sm:top-[80px]">
        <div className="mx-auto max-w-[1440px] px-5 pt-2.5 sm:px-8 sm:pt-3 lg:px-12">
          <button
            type="button"
            onClick={onBack}
            className="pointer-events-auto inline-flex h-10 items-center gap-2 rounded-full border border-white/[0.14] bg-[#101116]/72 px-4 text-sm font-medium text-[#EEF0F7] shadow-[0_8px_24px_-10px_rgba(0,0,0,0.75)] backdrop-blur-[10px] transition-all duration-200 hover:border-[#647CFF]/65 hover:bg-[#191B23]/88 hover:text-white active:scale-[0.96] cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#647CFF]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back</span>
          </button>
        </div>
      </div>

      {/* Widescreen backdrop flush up to viewport top (y=0) */}
      <div className="relative h-[calc(52vh+76px)] min-h-[416px] max-h-[636px] w-full overflow-hidden bg-[#101116] sm:h-[calc(52vh+80px)] sm:min-h-[420px] sm:max-h-[640px]">
        <PosterArtwork item={current} variant="backdrop" priority />
        <div
          aria-hidden="true"
          className="animate-ambient-drift pointer-events-none absolute inset-0 transition-opacity duration-700"
          style={{
            opacity: ambientReady ? 1 : 0.6,
            background: `radial-gradient(ellipse 76% 90% at 20% 82%, ${hexToRgba(
              ambientColor,
              0.62
            )}, transparent 66%), radial-gradient(ellipse 64% 72% at 84% 20%, ${hexToRgba(
              ambientColor,
              0.44
            )}, transparent 68%), radial-gradient(ellipse 46% 52% at 52% 48%, ${hexToRgba(
              ambientColor,
              0.22
            )}, transparent 72%)`,
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-40 transition-all duration-700"
          style={{
            background: `linear-gradient(to bottom, ${hexToRgba(ambientColor, 0.36)}, transparent)`,
          }}
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#101116] via-[#101116]/40 to-[#101116]/14" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#101116]/72 via-[#101116]/28 to-transparent" />
      </div>

      {/* Main detail content pulled subtly into backdrop (overlapping mobile hero poster) */}
      <div className="relative z-10 mx-auto -mt-44 max-w-[1440px] px-5 sm:-mt-48 sm:px-8 md:-mt-44 lg:px-12">
        <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-[240px_1fr] md:gap-8 lg:grid-cols-[280px_1fr] lg:gap-12">
          {/* Portrait poster overlapping mobile hero edge cleanly */}
          <div className="mx-auto w-[184px] sm:w-[214px] md:sticky md:top-[146px] md:mx-0 md:w-full">
            <div
              className="aspect-[2/3] w-full overflow-hidden rounded-3xl border border-white/[0.16] bg-[#191B23] ring-1 ring-white/[0.08] transition-shadow duration-700"
              style={{
                boxShadow: `0 28px 64px -14px ${hexToRgba(
                  ambientColor,
                  0.62
                )}, 0 18px 36px -14px rgba(0,0,0,0.72)`,
              }}
            >
              <PosterArtwork item={current} variant="poster" priority />
            </div>
          </div>

          {/* Info column (centered under poster on mobile, left-aligned on tablet/desktop) */}
          <div className="flex min-w-0 w-full flex-col items-center pt-1 text-center md:items-start md:pt-20 md:text-left">
            <div className="flex flex-wrap items-center justify-center gap-2 md:justify-start">
              <span className="rounded-full border border-[#647CFF]/35 bg-[#647CFF]/15 px-3 py-1 text-xs font-semibold tracking-[0.03em] text-[#A8B4FF]">
                {current.type === 'tv' ? 'TV Series' : 'Feature Film'}
              </span>
              {displayedGenres.slice(0, 4).map((genre) =>
                onSelectGenre ? (
                  <button
                    key={genre}
                    type="button"
                    onClick={() => onSelectGenre(genre, current.type)}
                    aria-label={`Browse ${genre} titles`}
                    className="rounded-full border border-white/[0.12] bg-[#191B23]/92 px-3 py-1 text-xs font-medium text-[#E5E8F2] transition-all duration-150 hover:border-[#647CFF]/60 hover:bg-[#232736] hover:text-white active:scale-[0.96] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#647CFF]"
                  >
                    {genre}
                  </button>
                ) : (
                  <span
                    key={genre}
                    className="rounded-full border border-white/[0.12] bg-[#191B23]/92 px-3 py-1 text-xs font-medium text-[#E5E8F2]"
                  >
                    {genre}
                  </span>
                )
              )}
            </div>

            <h1
              className="mt-2.5 font-[family-name:var(--font-display)] text-[clamp(2.1rem,4vw,3.4rem)] font-bold leading-[1.06] tracking-[-0.025em] text-white"
              style={{ textWrap: 'balance' }}
            >
              {current.title}
            </h1>

            {current.tagline && (
              <p className="mt-2 text-base font-medium text-[#989DB0]">{current.tagline}</p>
            )}

            {/* Rounded modern metadata pills with emojis */}
            {(metadataFacts.length > 0 || typeof current.rating === 'number') && (
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5 text-sm font-medium text-[#E5E8F2] tabular-nums md:justify-start">
                {metadataFacts.map((fact) => (
                  <span
                    key={`${fact.label}-${fact.value}`}
                    aria-label={`${fact.label}: ${fact.value}`}
                    className="inline-flex items-center gap-2 rounded-full border border-white/[0.10] bg-[#191B23]/92 px-3.5 py-1.5"
                  >
                    <span aria-hidden="true" className="text-[14px] leading-none">
                      {fact.emoji}
                    </span>
                    <span>{fact.value}</span>
                  </span>
                ))}
                {typeof current.rating === 'number' && (
                  <span
                    aria-label={`Rating: ${current.rating.toFixed(1)} out of 10`}
                    className="inline-flex items-center gap-2 rounded-full border border-[#647CFF]/38 bg-[#647CFF]/16 px-3.5 py-1.5 font-semibold text-[#C8D1FF]"
                  >
                    <span aria-hidden="true" className="text-[14px] leading-none">
                      ⭐
                    </span>
                    <span>{current.rating.toFixed(1)} / 10</span>
                  </span>
                )}
              </div>
            )}

            {/* Primary action bar: Watch Now / Resume & Share */}
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3 md:justify-start">
              {canStream && (
                <button
                  type="button"
                  onClick={() => {
                    if (playerOpen) {
                      setPlayerOpen(false);
                    } else {
                      setPlayerOpen(true);
                      if (current.type === 'tv') {
                        const playingSeasonCount =
                          episodeMap[resolvedPlayingSeason]?.length ??
                          seasons.find((s) => s.seasonNumber === resolvedPlayingSeason)?.episodeCount;
                        onWatchProgress?.(current, {
                          season: resolvedPlayingSeason,
                          episode: playingEpisode,
                          episodeName: activeEpisodeName,
                          totalEpisodes: current.episodes,
                          seasonEpisodeCount: playingSeasonCount,
                        });
                      } else {
                        onWatchProgress?.(current);
                      }
                    }
                  }}
                  className="inline-flex h-11 items-center gap-2 rounded-full bg-[#647CFF] px-6 text-sm font-semibold text-white transition-all duration-200 hover:bg-[#7A8FFF] hover:shadow-[0_10px_28px_-10px_rgba(100,124,255,0.6)] active:scale-[0.97] cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#647CFF]"
                >
                  {playerOpen ? (
                    <>
                      <X className="h-4 w-4" aria-hidden="true" />
                      <span>Close Player</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                      <span>
                        {resumeEntry
                          ? current.type === 'tv' && resumeEntry.season && resumeEntry.episode
                            ? `Resume S${resumeEntry.season} E${resumeEntry.episode}`
                            : 'Resume'
                          : 'Watch Now'}
                      </span>
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => void handleShare()}
                aria-label={shareCopied ? 'Link copied to clipboard' : `Share ${current.title}`}
                className={`inline-flex h-11 items-center gap-2 rounded-full border px-5 text-sm font-medium transition-all duration-200 active:scale-[0.97] cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#647CFF] ${
                  shareCopied
                    ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-300'
                    : 'border-white/[0.12] bg-[#191B23]/85 text-[#E5E8F2] hover:border-[#647CFF]/60 hover:bg-[#232736] hover:text-white'
                }`}
              >
                {shareCopied ? (
                  <>
                    <Check className="h-4 w-4" aria-hidden="true" />
                    <span>Copied!</span>
                  </>
                ) : (
                  <>
                    <Share2 className="h-4 w-4" aria-hidden="true" />
                    <span>Share</span>
                  </>
                )}
              </button>
            </div>

            {/* Inline on-page streaming player */}
            {canStream && playerOpen && (
              <div ref={playerContainerRef} className="mt-8 w-full scroll-mt-24">
                <EmbedPlayer
                  key={current.id}
                  item={current}
                  season={resolvedPlayingSeason}
                  episode={playingEpisode}
                  episodeName={activeEpisodeName}
                  fallbackDurationSeconds={fallbackDurationSeconds}
                  onEpisodeChange={handlePlayerEpisodeChange}
                  onPlaybackProgress={handlePlayerProgress}
                />
              </div>
            )}

            {/* TV Season dropdown & named episode list */}
            {canStream && current.type === 'tv' && seasons.length > 0 && (
              <EpisodeList
                showId={current.id}
                seasons={seasons}
                selectedSeason={resolvedSelectedSeason}
                playingSeason={resolvedPlayingSeason}
                playingEpisode={playingEpisode}
                isPlayerOpen={playerOpen}
                episodeProgressMap={seasonEpisodeProgressMap}
                onSelectSeason={setSelectedSeason}
                onSelectEpisode={handleSelectEpisode}
                onEpisodesLoaded={handleEpisodesLoaded}
              />
            )}

            {/* Description / Synopsis */}
            <div className="mt-9 border-t border-[#262936]/80 pt-7">
              <h2 className="font-[family-name:var(--font-display)] text-base font-semibold text-white">
                Overview
              </h2>
              <p className="mt-3 max-w-[68ch] text-[15px] leading-[1.7] text-[#C7CBD9]">
                {current.synopsis || 'No description is currently available for this title.'}
              </p>
            </div>

            {/* Structured credits & metadata */}
            <dl className="mt-8 grid grid-cols-1 gap-x-8 gap-y-6 border-t border-[#262936]/80 pt-7 sm:grid-cols-2">
              {current.directorOrCreator && (
                <div>
                  <dt className="text-xs font-medium text-[#6E7387]">
                    {current.type === 'tv' ? 'Creator / Director' : 'Director'}
                  </dt>
                  <dd className="mt-1.5 text-sm font-medium text-[#F2F3F7] leading-relaxed">
                    {current.directorOrCreator}
                  </dd>
                </div>
              )}

              {languageInfo && (
                <div>
                  <dt className="text-xs font-medium text-[#6E7387]">Language</dt>
                  <dd className="mt-1.5">
                    <span className="inline-flex items-center gap-2 rounded-full border border-white/[0.10] bg-[#191B23] px-3.5 py-1.5 text-sm font-medium text-[#F2F3F7]">
                      <span aria-hidden="true" className="text-base leading-none">
                        {languageInfo.flag}
                      </span>
                      <span>{languageInfo.name}</span>
                    </span>
                  </dd>
                </div>
              )}

              {current.country && (
                <div>
                  <dt className="text-xs font-medium text-[#6E7387]">Origin</dt>
                  <dd className="mt-1.5 text-sm font-medium text-[#F2F3F7] leading-relaxed">
                    {current.country}
                  </dd>
                </div>
              )}

              {displayedGenres.length > 0 && (
                <div className={current.country ? undefined : 'sm:col-span-2'}>
                  <dt className="text-xs font-medium text-[#6E7387]">Genres</dt>
                  <dd className="mt-1.5 flex flex-wrap gap-2">
                    {displayedGenres.map((genre) =>
                      onSelectGenre ? (
                        <button
                          key={`box-${genre}`}
                          type="button"
                          onClick={() => onSelectGenre(genre, current.type)}
                          aria-label={`Browse ${genre} titles`}
                          className="rounded-full border border-white/[0.10] bg-[#191B23] px-3.5 py-1 text-xs font-medium text-[#E5E8F2] transition-all duration-150 hover:border-[#647CFF]/55 hover:bg-[#232736] hover:text-white active:scale-[0.96] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#647CFF]"
                        >
                          {genre}
                        </button>
                      ) : (
                        <span
                          key={`box-${genre}`}
                          className="rounded-full border border-white/[0.10] bg-[#191B23] px-3.5 py-1 text-xs font-medium text-[#E5E8F2]"
                        >
                          {genre}
                        </span>
                      )
                    )}
                  </dd>
                </div>
              )}

              {loadingDetails && (
                <div className="sm:col-span-2 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true" aria-label="Loading additional credits">
                  {[0, 1, 2].map((idx) => (
                    <div
                      key={idx}
                      className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-[#191B23]/60 p-2.5"
                    >
                      <div className="skeleton-shimmer h-12 w-12 shrink-0 rounded-full" />
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="skeleton-shimmer h-3.5 w-3/4 rounded" />
                        <div className="skeleton-shimmer h-3 w-1/2 rounded" />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </dl>

            {/* Cast cards with TMDB portraits */}
            <CastStrip
              members={castMembers}
              onSelectMember={onSearchQuery ? (name) => onSearchQuery(name) : undefined}
            />

            {/* Source Attribution & Image License Preservation */}
            {(current.sourceAttribution || current.posterAttribution) && (
              <div className="mt-8 border-t border-[#262936]/80 pt-6">
                <h2 className="font-[family-name:var(--font-display)] text-sm font-semibold text-[#E5E8F2]">
                  Source &amp; License Attribution
                </h2>
                <div className="mt-3 space-y-2 text-xs leading-relaxed text-[#989DB0]">
                  {current.sourceAttribution && (
                    <p>
                      Metadata:{' '}
                      {current.sourceAttribution.entityUrl ? (
                        <a
                          href={current.sourceAttribution.entityUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#C7CBD9] underline underline-offset-2 hover:text-[#647CFF]"
                        >
                          <span>
                            {current.sourceAttribution.providerName} (
                            {current.sourceAttribution.entityId})
                          </span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      ) : (
                        <span className="text-[#C7CBD9]">
                          {current.sourceAttribution.providerName}
                        </span>
                      )}
                      {' · '}
                      {current.sourceAttribution.licenseUrl ? (
                        <a
                          href={current.sourceAttribution.licenseUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#C7CBD9] underline underline-offset-2 hover:text-[#647CFF]"
                        >
                          {current.sourceAttribution.licenseName}
                        </a>
                      ) : (
                        <span>{current.sourceAttribution.licenseName}</span>
                      )}
                    </p>
                  )}

                  {current.posterAttribution && (
                    <p>
                      Image:{' '}
                      <a
                        href={current.posterAttribution.filePageUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[#C7CBD9] underline underline-offset-2 hover:text-[#647CFF]"
                      >
                        <span>{current.posterAttribution.source}</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                      {' · '}
                      {current.posterAttribution.licenseUrl ? (
                        <a
                          href={current.posterAttribution.licenseUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#C7CBD9] underline underline-offset-2 hover:text-[#647CFF]"
                        >
                          {current.posterAttribution.licenseShortName}
                        </a>
                      ) : (
                        <span className="text-[#C7CBD9]">
                          {current.posterAttribution.licenseShortName}
                        </span>
                      )}
                      {current.posterAttribution.artist && (
                        <span> · By {current.posterAttribution.artist}</span>
                      )}
                      {!current.posterAttribution.artist && current.posterAttribution.credit && (
                        <span> · Credit: {current.posterAttribution.credit}</span>
                      )}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Related titles shelf */}
      {related.length > 0 && (
        <div className="relative z-10 mt-14">
          <CategoryRow section={relatedSection} onSelectItem={onSelectItem} />
        </div>
      )}
    </article>
  );
}
