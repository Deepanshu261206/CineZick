import { useMemo, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import type { Genre, MediaItem, SortOption } from '../types/media';
import { ALL_GENRES, filterMediaItems } from '../utils/catalogFilters';
import { MediaCard } from './MediaCard';

interface CategoryGridViewProps {
  title: string;
  description: string;
  items: MediaItem[];
  showRanks?: boolean;
  showGenreFilter?: boolean;
  initialGenre?: Genre;
  onSelectItem: (item: MediaItem) => void;
  onBack?: () => void;
}

const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: 'popular', label: 'Most Popular' },
  { value: 'rating', label: 'Highest Rated' },
  { value: 'newest', label: 'Newest First' },
  { value: 'title', label: 'Title A–Z' },
];

export function CategoryGridView({
  title,
  description,
  items,
  showRanks = false,
  showGenreFilter = true,
  initialGenre,
  onSelectItem,
  onBack,
}: CategoryGridViewProps) {
  const [selectedGenre, setSelectedGenre] = useState<Genre | 'all'>(initialGenre ?? 'all');
  const [sortBy, setSortBy] = useState<SortOption>('popular');

  const hasRatings = useMemo(
    () => items.some((item) => typeof item.rating === 'number' && Number.isFinite(item.rating)),
    [items],
  );

  const availableSortOptions = useMemo(
    () => (hasRatings ? SORT_OPTIONS : SORT_OPTIONS.filter((opt) => opt.value !== 'rating')),
    [hasRatings],
  );

  const effectiveSortBy: SortOption = sortBy === 'rating' && !hasRatings ? 'popular' : sortBy;

  const availableGenres = useMemo(() => {
    const present = new Set<Genre>();
    for (const item of items) {
      for (const g of item.genres) {
        present.add(g);
      }
    }
    return ALL_GENRES.filter((g) => present.has(g));
  }, [items]);

  const displayedItems = useMemo(() => {
    if (showRanks && selectedGenre === 'all' && effectiveSortBy === 'popular') {
      return items;
    }
    return filterMediaItems(items, {
      genre: selectedGenre,
      sortBy: effectiveSortBy,
    });
  }, [items, selectedGenre, effectiveSortBy, showRanks]);

  const shouldRenderRanks = showRanks && selectedGenre === 'all' && effectiveSortBy === 'popular';

  return (
    <section className="mx-auto min-h-[75vh] w-full max-w-[1440px] px-5 pt-10 pb-10 sm:px-8 sm:pt-12 lg:px-12 animate-view-in">
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          className="mb-6 inline-flex h-9 items-center gap-2 text-sm font-medium text-[#989DB0] transition-colors hover:text-white cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#647CFF] rounded-sm"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Home</span>
        </button>
      )}

      <div className="flex flex-col gap-6 border-b border-[#262936]/80 pb-8 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-[family-name:var(--font-display)] text-3xl font-bold tracking-[-0.02em] text-white sm:text-4xl">
            {title}
          </h1>
          <p className="mt-2 max-w-[60ch] text-[15px] text-[#989DB0]">{description}</p>
        </div>

        <div className="flex items-center gap-4 shrink-0">
          <span className="text-sm text-[#989DB0] tabular-nums whitespace-nowrap">
            {displayedItems.length} {displayedItems.length === 1 ? 'title' : 'titles'}
          </span>

          <label className="sr-only" htmlFor="catalog-sort">
            Sort titles
          </label>
          <select
            id="catalog-sort"
            value={effectiveSortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            className="h-10 rounded-full border border-[#262936] bg-[#191B23] px-4 text-sm font-medium text-[#F2F3F7] focus:border-[#647CFF] focus:outline-none cursor-pointer"
          >
            {availableSortOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Interactive genre filter tabs */}
      {showGenreFilter && availableGenres.length > 1 && (
        <div
          className="no-scrollbar mt-6 flex items-center gap-2 overflow-x-auto pb-2"
          role="tablist"
          aria-label="Filter by genre"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedGenre === 'all'}
            onClick={() => setSelectedGenre('all')}
            className={`h-9 rounded-full px-4 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#647CFF] ${
              selectedGenre === 'all'
                ? 'bg-[#647CFF] text-white'
                : 'bg-[#191B23] text-[#989DB0] border border-[#262936] hover:text-white hover:border-[#647CFF]/45'
            }`}
          >
            All Genres
          </button>
          {availableGenres.map((genre) => {
            const active = selectedGenre === genre;
            return (
              <button
                key={genre}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedGenre(genre)}
                className={`h-9 rounded-full px-4 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#647CFF] ${
                  active
                    ? 'bg-[#647CFF] text-white'
                    : 'bg-[#191B23] text-[#989DB0] border border-[#262936] hover:text-white hover:border-[#647CFF]/45'
                }`}
              >
                {genre}
              </button>
            );
          })}
        </div>
      )}

      {/* Results grid or empty state */}
      {displayedItems.length > 0 ? (
        <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 sm:gap-x-5 md:grid-cols-4 lg:grid-cols-5">
          {displayedItems.map((item, idx) => (
            <MediaCard
              key={item.id}
              item={item}
              rank={shouldRenderRanks ? idx + 1 : undefined}
              onSelect={onSelectItem}
            />
          ))}
        </div>
      ) : (
        <div className="mt-16 flex flex-col items-center justify-center rounded-2xl border border-[#262936] bg-[#191B23]/55 px-6 py-16 text-center">
          <p className="font-[family-name:var(--font-display)] text-lg font-semibold text-white">
            No matching titles
          </p>
          <p className="mt-2 max-w-md text-sm text-[#989DB0]">
            No entries match the selected genre filter right now. Reset filters to view the full
            collection.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedGenre('all');
              setSortBy('popular');
            }}
            className="mt-6 h-10 rounded-full bg-[#647CFF] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#7A8FFF] cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      )}
    </section>
  );
}
