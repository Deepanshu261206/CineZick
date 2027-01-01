import { useEffect, useMemo, useRef } from 'react';
import type { MediaItem } from '../types/media';
import {
  buildBingeapiEmbedUrl,
  getAvailableSeasons,
  getEmbedTargetForItem,
  getEpisodeCountForSeason,
} from '../utils/bingeapiPlayer';
import { parseBingeapiPlayerMessage } from '../utils/playbackProgress';

const ALLOWED_BINGEAPI_ORIGIN_RE = /^https:\/\/(?:[\w-]+\.)?bingeapi\.(?:st|com)$/i;
const SAVE_THROTTLE_MS = 3000;
const SEEK_SAVE_DELTA_SECONDS = 8;

interface EmbedPlayerProps {
  item: MediaItem;
  season?: number;
  episode?: number;
  episodeName?: string;
  fallbackDurationSeconds?: number;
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
  onPlaybackProgress,
}: EmbedPlayerProps) {
  const target = getEmbedTargetForItem(item);
  const seasons = useMemo(() => (item.type === 'tv' ? getAvailableSeasons(item) : []), [item]);
  const initialSeason = seasons[0]?.seasonNumber ?? 1;

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const onProgressRef = useRef(onPlaybackProgress);
  const fallbackDurationRef = useRef(fallbackDurationSeconds);
  const lastTimeRef = useRef(0);
  const lastDurationRef = useRef(0);
  const lastSavedAtRef = useRef(0);
  const lastSavedTimeRef = useRef(0);

  onProgressRef.current = onPlaybackProgress;
  fallbackDurationRef.current = fallbackDurationSeconds;

  const resolvedSeason = seasons.some((s) => s.seasonNumber === season)
    ? season
    : initialSeason;
  const episodeCount =
    item.type === 'tv' ? getEpisodeCountForSeason(seasons, resolvedSeason) : 1;
  const resolvedEpisode = Math.min(Math.max(1, episode), episodeCount);

  // Single source of truth: the iframe URL always matches the selected season & episode.
  const embedUrl = target
    ? buildBingeapiEmbedUrl({
        mediaType: target.mediaType,
        id: target.id,
        season: resolvedSeason,
        episode: resolvedEpisode,
        title: '1',
        ...(target.mediaType === 'tv'
          ? { next: '1' as const, autonext: '1' as const }
          : {}),
      })
    : null;

  useEffect(() => {
    lastTimeRef.current = 0;
    lastDurationRef.current = fallbackDurationRef.current ?? 0;
    lastSavedAtRef.current = 0;
    lastSavedTimeRef.current = 0;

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

    const handleMessage = (event: MessageEvent) => {
      if (!iframeRef.current) return;
      const fromPlayerFrame = event.source === iframeRef.current.contentWindow;
      const fromBingeapiOrigin = ALLOWED_BINGEAPI_ORIGIN_RE.test(event.origin);
      const trustedFrame = fromPlayerFrame || fromBingeapiOrigin;

      const parsed = parseBingeapiPlayerMessage(event.data, fallbackDurationRef.current, {
        trustedFrame,
      });
      if (!parsed) return;

      if (parsed.duration && parsed.duration > 0) {
        lastDurationRef.current = parsed.duration;
      }

      if (parsed.type === 'duration') {
        if (lastTimeRef.current > 0) emitSave(true);
        return;
      }

      if (parsed.type === 'ended') {
        if (lastDurationRef.current > 0) {
          lastTimeRef.current = lastDurationRef.current;
        }
        emitSave(true, true);
        return;
      }

      if (typeof parsed.currentTime === 'number' && parsed.currentTime >= 0) {
        lastTimeRef.current = parsed.currentTime;
      }

      if (parsed.type === 'time' || parsed.type === 'pause') {
        emitSave(parsed.type === 'pause');
      }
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
  }, [embedUrl]);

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
          key={target.id}
          src={embedUrl}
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
