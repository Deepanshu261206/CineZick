import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MediaItem } from '../types/media';
import {
  buildBingeapiEmbedUrl,
  getAdjacentEpisode,
  getAvailableSeasons,
  getEmbedTargetForItem,
  getEpisodeCountForSeason,
} from '../utils/bingeapiPlayer';
import { parseBingeapiPlayerMessage } from '../utils/playbackProgress';

const ALLOWED_BINGEAPI_ORIGIN_RE = /^https:\/\/(?:[\w-]+\.)?bingeapi\.(?:st|com)$/i;
const SAVE_THROTTLE_MS = 3000;
const SEEK_SAVE_DELTA_SECONDS = 8;
const NEAR_END_RATIO = 0.78;
const AUTO_ADVANCE_COOLDOWN_MS = 8000;
const SEEK_GUARD_MS = 4000;

interface EmbedPlayerProps {
  item: MediaItem;
  season?: number;
  episode?: number;
  episodeName?: string;
  fallbackDurationSeconds?: number;
  onEpisodeChange?: (season: number, episode: number, options?: { fromIframe?: boolean }) => void;
  onPlaybackProgress?: (update: {
    currentTime: number;
    duration: number;
    completed?: boolean;
  }) => void;
}

export function EmbedPlayer({
  item,
  season = 1,
  episode = 1,
  episodeName,
  fallbackDurationSeconds,
  onEpisodeChange,
  onPlaybackProgress,
}: EmbedPlayerProps) {
  const target = getEmbedTargetForItem(item);
  const seasons = useMemo(() => (item.type === 'tv' ? getAvailableSeasons(item) : []), [item]);
  const initialSeason = seasons[0]?.seasonNumber ?? 1;

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const onProgressRef = useRef(onPlaybackProgress);
  const onEpisodeChangeRef = useRef(onEpisodeChange);
  const fallbackDurationRef = useRef(fallbackDurationSeconds);
  const seasonsRef = useRef(seasons);

  const lastTimeRef = useRef(0);
  const lastDurationRef = useRef(0);
  const measuredDurationRef = useRef(0);
  const lastSavedAtRef = useRef(0);
  const lastSavedTimeRef = useRef(0);
  const maxTimeRef = useRef(0);
  const endedAtRef = useRef(0);
  const nearEndRef = useRef(false);
  const lastSeekAtRef = useRef(0);
  const lastAutoAdvanceAtRef = useRef(0);
  const iframeLoadCountRef = useRef(0);

  const currentSeasonRef = useRef(season);
  const currentEpisodeRef = useRef(episode);
  const iframeSyncedTargetRef = useRef<{ season: number; episode: number } | null>(null);

  onProgressRef.current = onPlaybackProgress;
  onEpisodeChangeRef.current = onEpisodeChange;
  fallbackDurationRef.current = fallbackDurationSeconds;
  seasonsRef.current = seasons;

  const resolvedSeason = seasons.some((s) => s.seasonNumber === season)
    ? season
    : initialSeason;
  const episodeCount =
    item.type === 'tv' ? getEpisodeCountForSeason(seasons, resolvedSeason) : 1;
  const resolvedEpisode = Math.min(Math.max(1, episode), episodeCount);

  currentSeasonRef.current = resolvedSeason;
  currentEpisodeRef.current = resolvedEpisode;

  const nextEpisode =
    item.type === 'tv'
      ? getAdjacentEpisode(seasons, resolvedSeason, resolvedEpisode, 'next')
      : null;
  const nextEpisodeRef = useRef(nextEpisode);
  nextEpisodeRef.current = nextEpisode;

  // When an episode change came from inside the iframe itself, avoid reloading the iframe src
  const [iframeTarget, setIframeTarget] = useState<{ season: number; episode: number }>({
    season: resolvedSeason,
    episode: resolvedEpisode,
  });

  useEffect(() => {
    const synced = iframeSyncedTargetRef.current;
    if (synced && synced.season === resolvedSeason && synced.episode === resolvedEpisode) {
      return;
    }
    iframeSyncedTargetRef.current = null;
    setIframeTarget((prev) =>
      prev.season === resolvedSeason && prev.episode === resolvedEpisode
        ? prev
        : { season: resolvedSeason, episode: resolvedEpisode }
    );
  }, [resolvedSeason, resolvedEpisode]);

  const embedUrl = target
    ? buildBingeapiEmbedUrl({
        mediaType: target.mediaType,
        id: target.id,
        season: iframeTarget.season,
        episode: iframeTarget.episode,
        title: '1',
        ...(target.mediaType === 'tv'
          ? { next: '1' as const, autonext: '1' as const }
          : {}),
      })
    : null;

  const forceReloadNextEpisode = useCallback(() => {
    const targetNext = nextEpisodeRef.current;
    if (!targetNext || item.type !== 'tv') return;
    const cb = onProgressRef.current;
    if (cb && lastTimeRef.current > 0) {
      const dur = lastDurationRef.current || fallbackDurationRef.current || 0;
      cb({ currentTime: lastTimeRef.current, duration: dur, completed: true });
    }
    iframeSyncedTargetRef.current = null;
    onEpisodeChangeRef.current?.(targetNext.season, targetNext.episode, { fromIframe: false });
  }, [item.type]);

  const advanceToNextEpisodeFromIframe = useCallback(() => {
    if (item.type !== 'tv') return false;
    const now = Date.now();
    if (now - lastAutoAdvanceAtRef.current < AUTO_ADVANCE_COOLDOWN_MS) return false;
    const next = getAdjacentEpisode(
      seasonsRef.current,
      currentSeasonRef.current,
      currentEpisodeRef.current,
      'next'
    );
    if (!next) return false;

    const cb = onProgressRef.current;
    if (cb && lastTimeRef.current > 0) {
      const dur = lastDurationRef.current || fallbackDurationRef.current || 0;
      cb({ currentTime: lastTimeRef.current, duration: dur, completed: true });
    }

    lastAutoAdvanceAtRef.current = now;
    lastTimeRef.current = 0;
    lastDurationRef.current = 0;
    measuredDurationRef.current = 0;
    lastSavedAtRef.current = 0;
    lastSavedTimeRef.current = 0;
    maxTimeRef.current = 0;
    endedAtRef.current = 0;
    nearEndRef.current = false;
    iframeSyncedTargetRef.current = { season: next.season, episode: next.episode };
    onEpisodeChangeRef.current?.(next.season, next.episode, { fromIframe: true });
    return true;
  }, [item.type]);

  const handleIframeLoad = useCallback(() => {
    iframeLoadCountRef.current += 1;
    if (iframeLoadCountRef.current <= 1 || item.type !== 'tv') return;
    if (endedAtRef.current > 0 || nearEndRef.current) {
      advanceToNextEpisodeFromIframe();
    }
  }, [advanceToNextEpisodeFromIframe, item.type]);

  useEffect(() => {
    lastTimeRef.current = 0;
    lastDurationRef.current = fallbackDurationRef.current ?? 0;
    measuredDurationRef.current = 0;
    lastSavedAtRef.current = 0;
    lastSavedTimeRef.current = 0;
    maxTimeRef.current = 0;
    endedAtRef.current = 0;
    nearEndRef.current = false;
    lastSeekAtRef.current = 0;
    iframeLoadCountRef.current = 0;

    if (!embedUrl) return;

    const emitSave = (force: boolean, completed?: boolean) => {
      const cb = onProgressRef.current;
      if (!cb) return;
      const currentTime = lastTimeRef.current;
      const duration = lastDurationRef.current || fallbackDurationRef.current || 0;
      if (currentTime <= 0 && !completed) return;

      const now = Date.now();
      const isFirstSave = lastSavedAtRef.current === 0;
      const elapsed = now - lastSavedAtRef.current;
      const jumped = Math.abs(currentTime - lastSavedTimeRef.current) >= SEEK_SAVE_DELTA_SECONDS;
      if (!force && !isFirstSave && !jumped && elapsed < SAVE_THROTTLE_MS) return;

      lastSavedAtRef.current = now;
      lastSavedTimeRef.current = currentTime;
      cb({ currentTime, duration, completed });
    };

    const syncEpisodeFromIframe = (incomingSeason?: number, incomingEpisode?: number) => {
      if (item.type !== 'tv') return;
      if (incomingSeason === undefined && incomingEpisode === undefined) return;
      const nextSeason = incomingSeason ?? currentSeasonRef.current;
      const nextEp = incomingEpisode ?? currentEpisodeRef.current;
      if (
        nextSeason === currentSeasonRef.current &&
        nextEp === currentEpisodeRef.current
      ) {
        return;
      }
      emitSave(true);
      lastAutoAdvanceAtRef.current = Date.now();
      lastTimeRef.current = 0;
      lastDurationRef.current = 0;
      measuredDurationRef.current = 0;
      lastSavedAtRef.current = 0;
      lastSavedTimeRef.current = 0;
      maxTimeRef.current = 0;
      endedAtRef.current = 0;
      nearEndRef.current = false;
      iframeSyncedTargetRef.current = { season: nextSeason, episode: nextEp };
      onEpisodeChangeRef.current?.(nextSeason, nextEp, { fromIframe: true });
    };

    const handleMessage = (event: MessageEvent) => {
      if (!iframeRef.current) return;
      const fromPlayerFrame = event.source === iframeRef.current.contentWindow;
      const fromBingeapiOrigin = ALLOWED_BINGEAPI_ORIGIN_RE.test(event.origin);
      const trustedFrame = fromPlayerFrame || fromBingeapiOrigin;

      const parsed = parseBingeapiPlayerMessage(event.data, fallbackDurationRef.current, {
        trustedFrame,
      });
      if (!parsed) return;

      if (parsed.type === 'next_episode') {
        advanceToNextEpisodeFromIframe();
        return;
      }

      if (parsed.season !== undefined || parsed.episode !== undefined) {
        syncEpisodeFromIframe(parsed.season, parsed.episode);
      }

      if (parsed.type === 'episode') {
        return;
      }

      if (parsed.isSeek) {
        lastSeekAtRef.current = Date.now();
      }

      const prevDuration = measuredDurationRef.current;
      if (parsed.duration && parsed.duration > 0) {
        measuredDurationRef.current = parsed.duration;
        lastDurationRef.current = parsed.duration;
      }

      if (
        item.type === 'tv' &&
        parsed.type === 'duration' &&
        (endedAtRef.current > 0 || nearEndRef.current) &&
        prevDuration > 0 &&
        parsed.duration &&
        Math.abs(parsed.duration - prevDuration) >= 2 &&
        Date.now() - lastSeekAtRef.current > SEEK_GUARD_MS
      ) {
        advanceToNextEpisodeFromIframe();
        return;
      }

      if (parsed.type === 'duration') {
        if (lastTimeRef.current > 0) {
          emitSave(true);
        }
        return;
      }

      if (parsed.type === 'ended') {
        if (lastDurationRef.current > 0) {
          lastTimeRef.current = lastDurationRef.current;
        }
        endedAtRef.current = Date.now();
        nearEndRef.current = true;
        emitSave(true, true);
        return;
      }

      if (typeof parsed.currentTime === 'number' && parsed.currentTime >= 0) {
        const effectiveDuration = lastDurationRef.current || fallbackDurationRef.current || 0;
        const recentlySeeked = Date.now() - lastSeekAtRef.current <= SEEK_GUARD_MS;

        // If the episode already ended or nearly ended and the player restarts at <= 15s
        // without signaling a new episode/duration, actively load the next episode
        // instead of letting it replay the same episode.
        if (
          item.type === 'tv' &&
          !parsed.isSeek &&
          !recentlySeeked &&
          parsed.currentTime <= 15 &&
          (endedAtRef.current > 0 || (nearEndRef.current && maxTimeRef.current >= 120))
        ) {
          if (nextEpisodeRef.current && Date.now() - lastAutoAdvanceAtRef.current >= AUTO_ADVANCE_COOLDOWN_MS) {
            lastAutoAdvanceAtRef.current = Date.now();
            forceReloadNextEpisode();
            return;
          }
        }

        lastTimeRef.current = parsed.currentTime;
        if (parsed.currentTime > maxTimeRef.current) {
          maxTimeRef.current = parsed.currentTime;
        }
        if (effectiveDuration > 0 && parsed.currentTime / effectiveDuration >= NEAR_END_RATIO) {
          nearEndRef.current = true;
        }
      }

      emitSave(parsed.type === 'pause');
    };

    window.addEventListener('message', handleMessage);
    const onFlush = () => emitSave(true);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') emitSave(true);
    };
    window.addEventListener('beforeunload', onFlush);
    window.addEventListener('pagehide', onFlush);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      emitSave(true);
      window.removeEventListener('message', handleMessage);
      window.removeEventListener('beforeunload', onFlush);
      window.removeEventListener('pagehide', onFlush);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [advanceToNextEpisodeFromIframe, embedUrl, forceReloadNextEpisode, item.type]);

  if (!target || !embedUrl) {
    return null;
  }

  const nowPlayingLabel =
    item.type === 'tv'
      ? `${item.title} · S${resolvedSeason} E${resolvedEpisode}`
      : item.title;

  return (
    <section
      aria-label={`Stream ${item.title}`}
      className="overflow-hidden rounded-2xl border border-[#262936] bg-black shadow-2xl shadow-black/45 animate-modal-in"
    >
      <div className="aspect-video w-full bg-black">
        <iframe
          ref={iframeRef}
          key={embedUrl}
          src={embedUrl}
          onLoad={handleIframeLoad}
          title={`Watch ${nowPlayingLabel}`}
          width="100%"
          height="100%"
          className="h-full w-full border-0"
          allow="autoplay; fullscreen *; picture-in-picture; encrypted-media"
        />
      </div>

      {/* Compact TV episode indicator strip below the video */}
      {item.type === 'tv' && (
        <div className="border-t border-[#262936] bg-[#14161D] px-4 py-2.5 text-left sm:px-5">
          <p className="truncate text-xs font-semibold text-white tabular-nums">
            <span className="text-[#8FA0FF]">
              S{resolvedSeason} E{resolvedEpisode}
            </span>
            {episodeName && (
              <>
                <span aria-hidden="true" className="mx-1.5 text-[#6E7387]">
                  ·
                </span>
                <span className="text-[#E5E8F2]">{episodeName}</span>
              </>
            )}
          </p>
        </div>
      )}
    </section>
  );
}
