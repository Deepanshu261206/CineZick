import { useEffect, useRef, useState } from 'react';
import type { CastMember } from '../types/media';

interface CastStripProps {
  members: CastMember[];
  onSelectMember?: (name: string) => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function CastAvatar({ member }: { member: CastMember }) {
  const [imgFailed, setImgFailed] = useState(false);
  const [imgLoaded, setImgLoaded] = useState(false);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    const img = imgRef.current;
    if (member.profileUrl && img && img.complete && img.naturalWidth > 0) {
      setImgLoaded(true);
    }
  }, [member.profileUrl]);

  if (member.profileUrl && !imgFailed) {
    return (
      <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-full border border-white/[0.12] bg-[#191B23] sm:h-14 sm:w-14">
        {!imgLoaded && (
          <div aria-hidden="true" className="skeleton-shimmer absolute inset-0 rounded-full" />
        )}
        <img
          ref={imgRef}
          src={member.profileUrl}
          alt={member.name}
          loading="lazy"
          decoding="async"
          onLoad={() => setImgLoaded(true)}
          onError={() => setImgFailed(true)}
          className={`h-full w-full object-cover object-top transition-all duration-300 group-hover:scale-105 ${
            imgLoaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-white/[0.10] bg-[#20232E] font-[family-name:var(--font-display)] text-sm font-semibold text-[#9BA8FF] sm:h-14 sm:w-14"
    >
      {getInitials(member.name)}
    </div>
  );
}

export function CastStrip({ members, onSelectMember }: CastStripProps) {
  if (members.length === 0) return null;

  return (
    <div className="mt-8 border-t border-[#262936]/80 pt-7">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-[family-name:var(--font-display)] text-base font-semibold text-white">
          Cast
        </h2>
        {onSelectMember && (
          <span className="text-xs text-[#6E7387]">Tap to search</span>
        )}
      </div>

      <div className="no-scrollbar mt-4 flex gap-3 overflow-x-auto pb-2 snap-x snap-mandatory sm:grid sm:grid-cols-2 sm:gap-3 sm:overflow-visible sm:pb-0 lg:grid-cols-3">
        {members.map((member) => {
          const cardClass =
            'group flex min-w-[200px] shrink-0 snap-start items-center gap-3 rounded-2xl border border-white/[0.08] bg-[#191B23]/80 p-2.5 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-[#647CFF]/55 hover:bg-[#20232E]/95 active:scale-[0.98] sm:min-w-0 sm:shrink';

          if (onSelectMember) {
            return (
              <button
                key={`${member.name}-${member.character ?? ''}`}
                type="button"
                onClick={() => onSelectMember(member.name)}
                aria-label={`Search titles featuring ${member.name}`}
                className={`${cardClass} cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#647CFF]`}
              >
                <CastAvatar member={member} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-[#F2F3F7] transition-colors group-hover:text-white">
                    {member.name}
                  </p>
                  {member.character && (
                    <p className="mt-0.5 truncate text-xs text-[#989DB0]">{member.character}</p>
                  )}
                </div>
              </button>
            );
          }

          return (
            <div key={`${member.name}-${member.character ?? ''}`} className={cardClass}>
              <CastAvatar member={member} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-[#F2F3F7]">{member.name}</p>
                {member.character && (
                  <p className="mt-0.5 truncate text-xs text-[#989DB0]">{member.character}</p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
