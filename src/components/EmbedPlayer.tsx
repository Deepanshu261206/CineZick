import { useMemo } from 'react';
import type { MediaItem } from '../types/media';
import {
  buildBingeapiEmbedUrl,
  getAvailableSeasons,
  getEmbedTargetForItem,
  getEpisodeCountForSeason,
} from '../utils/bingeapiPlayer';

interface EmbedPlayerProps {
  item: MediaItem;
  season?: number;
  episode?: number;
  episodeName?: string;
}

export function EmbedPlayer({
  item,
  season = 1,
  episode = 1,
  episodeName,
}: EmbedPlayerProps) {
  const target = getEmbedTargetForItem(item);
  const seasons = useMemo(() => (item.type === 'tv' ? getAvailableSeasons(item) : []), [item]);
  const initialSeason = seasons[0]?.seasonNumber ?? 1;

  if (!target) {
    return null;
  }

  const resolvedSeason = seasons.some((s) => s.seasonNumber === season)
    ? season
    : initialSeason;
  const episodeCount =
    item.type === 'tv' ? getEpisodeCountForSeason(seasons, resolvedSeason) : 1;
  const resolvedEpisode = Math.min(Math.max(1, episode), episodeCount);

  const embedUrl = buildBingeapiEmbedUrl({
    mediaType: target.mediaType,
    id: target.id,
    season: resolvedSeason,
    episode: resolvedEpisode,
  });

  if (!embedUrl) {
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
      {/* Responsive 16:9 BingeAPI iframe with built-in player title and fullscreen controls */}
      <div className="relative aspect-video w-full bg-black">
        <iframe
          key={embedUrl}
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
        <div className="border-t border-[#262936] bg-[#14161D] px-4 py-2.5 sm:px-5">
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
