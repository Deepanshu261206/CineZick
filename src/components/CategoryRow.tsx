import { useRef, useState, useEffect, useCallback } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { CategoryId, CategorySection, MediaItem } from '../types/media';
import { MediaCard } from './MediaCard';

const CATEGORY_ACCENTS: Record<CategoryId, { bar: string; glow: string }> = {
  trending: {
    bar: 'from-[#647CFF] to-[#9B8AFF]',
    glow: 'bg-[#647CFF]',
  },
  'top-10': {
    bar: 'from-[#F59E0B] to-[#FCD34D]',
    glow: 'bg-[#F59E0B]',
  },
  'popular-movies': {
    bar: 'from-[#38BDF8] to-[#647CFF]',
    glow: 'bg-[#38BDF8]',
  },
  action: {
    bar: 'from-[#F97316] to-[#EF4444]',
    glow: 'bg-[#F97316]',
  },
  thriller: {
    bar: 'from-[#10B981] to-[#22D3EE]',
    glow: 'bg-[#10B981]',
  },
  horror: {
    bar: 'from-[#F43F5E] to-[#991B1B]',
    glow: 'bg-[#E11D48]',
  },
  romance: {
    bar: 'from-[#F472B6] to-[#EC4899]',
    glow: 'bg-[#EC4899]',
  },
  'popular-tv': {
    bar: 'from-[#A78BFA] to-[#6366F1]',
    glow: 'bg-[#8B5CF6]',
  },
  'recently-added': {
    bar: 'from-[#60A5FA] to-[#818CF8]',
    glow: 'bg-[#60A5FA]',
  },
};

interface CategoryRowProps {
  section: CategorySection;
  onSelectItem: (item: MediaItem) => void;
  onViewAll?: (section: CategorySection) => void;
}

export function CategoryRow({ section, onSelectItem, onViewAll }: CategoryRowProps) {
  const accent = CATEGORY_ACCENTS[section.id] ?? CATEGORY_ACCENTS.trending;
  const sectionRef = useRef<HTMLElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);
  const [revealed, setRevealed] = useState(false);

  const updateScrollState = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 8);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 8);
  }, []);

  useEffect(() => {
    updateScrollState();
    const el = scrollerRef.current;
    if (!el) return;
    let rafId: number | null = null;
    const scheduleUpdate = () => {
      if (rafId === null) {
        rafId = window.requestAnimationFrame(() => {
          rafId = null;
          updateScrollState();
        });
      }
    };
    el.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate);
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      el.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
    };
  }, [section.items.length, updateScrollState]);

  useEffect(() => {
    const node = sectionRef.current;
    if (!node) return;
    if (typeof IntersectionObserver === 'undefined') {
      setRevealed(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setRevealed(true);
          observer.disconnect();
        }
      },
      { rootMargin: '0px 0px -60px 0px', threshold: 0.06 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const scrollByDirection = (direction: 'left' | 'right') => {
    const el = scrollerRef.current;
    if (!el) return;
    const distance = Math.max(el.clientWidth * 0.78, 320);
    el.scrollBy({
      left: direction === 'left' ? -distance : distance,
      behavior: 'smooth',
    });
  };

  return (
    <section
      ref={sectionRef}
      aria-labelledby={`section-heading-${section.id}`}
      className={`relative mx-auto w-full max-w-[1440px] px-5 sm:px-8 lg:px-12 ${
        revealed ? 'animate-row-reveal' : 'opacity-0'
      }`}
    >
      {/* Header row */}
      <div className="mb-5 flex items-end justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <span aria-hidden="true" className="relative flex h-6 w-1.5 shrink-0 items-center justify-center sm:h-7">
            <span
              className={`absolute -inset-x-1.5 -inset-y-1 rounded-full ${accent.glow} opacity-55 blur-[7px]`}
            />
            <span
              className={`relative h-full w-full rounded-full bg-gradient-to-b ${accent.bar}`}
            />
          </span>
          <h2
            id={`section-heading-${section.id}`}
            className="truncate font-[family-name:var(--font-display)] text-xl font-semibold tracking-[-0.015em] text-[#F2F3F7] sm:text-2xl"
          >
            {section.title}
          </h2>
        </div>

        {onViewAll && (
          <button
            type="button"
            onClick={() => onViewAll(section)}
            className="group inline-flex items-center gap-1 py-1 text-sm font-medium text-[#989DB0] transition-colors duration-200 hover:text-[#647CFF] cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#647CFF] rounded-sm"
          >
            <span>View All</span>
            <ChevronRight
              className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1"
              aria-hidden="true"
            />
          </button>
        )}
      </div>

      {/* Horizontal scroll shelf */}
      <div className="group/shelf relative">
        {canScrollLeft && (
          <button
            type="button"
            onClick={() => scrollByDirection('left')}
            aria-label={`Scroll ${section.title} left`}
            className="hidden lg:flex absolute -left-4 top-[36%] z-20 h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-[#191B23]/96 border border-white/[0.14] text-[#F2F3F7] shadow-lg transition-[transform,opacity,border-color,color] duration-200 hover:border-[#647CFF] hover:scale-105 hover:text-white active:scale-95 opacity-0 group-hover/shelf:opacity-100 focus-visible:opacity-100 cursor-pointer"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>
        )}

        <div
          ref={scrollerRef}
          className="no-scrollbar -mx-5 -mb-2 -mt-3 flex gap-4 overflow-x-auto overscroll-x-contain px-5 scroll-px-5 pb-5 pt-4 snap-x snap-mandatory sm:-mx-0 sm:gap-5 sm:px-0 sm:scroll-px-0"
        >
          {section.items.map((item, idx) => (
            <MediaCard
              key={item.id}
              item={item}
              rank={section.showRanks ? idx + 1 : undefined}
              onSelect={onSelectItem}
              style={
                revealed
                  ? { animationDelay: `${Math.min(idx, 8) * 55}ms` }
                  : undefined
              }
              className={`w-[44vw] max-w-[196px] min-w-[152px] shrink-0 snap-start sm:w-[190px] lg:w-[208px] lg:max-w-none ${
                revealed ? 'animate-card-reveal' : 'opacity-0'
              }`}
            />
          ))}
        </div>

        {canScrollRight && (
          <button
            type="button"
            onClick={() => scrollByDirection('right')}
            aria-label={`Scroll ${section.title} right`}
            className="hidden lg:flex absolute -right-4 top-[36%] z-20 h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-[#191B23]/96 border border-white/[0.14] text-[#F2F3F7] shadow-lg transition-[transform,opacity,border-color,color] duration-200 hover:border-[#647CFF] hover:scale-105 hover:text-white active:scale-95 opacity-0 group-hover/shelf:opacity-100 focus-visible:opacity-100 cursor-pointer"
          >
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
      </div>
    </section>
  );
}
