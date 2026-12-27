import { useEffect, useMemo, useRef, useState } from 'react';
import { Clock, Loader2, Search, X } from 'lucide-react';
import { catalogService } from '../services/catalogService';
import type { Genre, MediaItem } from '../types/media';
import { ALL_GENRES, searchCatalog, sortMediaItems } from '../utils/catalogFilters';
import {
  addRecentSearchItem,
  parseRecentSearchItems,
  RECENT_SEARCHES_STORAGE_KEY,
  recentItemToMediaItem,
  removeRecentSearchItem,
  type RecentSearchItem,
} from '../utils/recentSearches';
import { MediaCard } from './MediaCard';
import { PosterArtwork } from './PosterArtwork';

interface SearchModalProps {
  isOpen: boolean;
  items: MediaItem[];
  initialQuery?: string;
  onClose: () => void;
  onSelectItem: (item: MediaItem) => void;
}

function loadStoredRecentItems(): RecentSearchItem[] {
  if (typeof window === 'undefined') return [];
  try {
    return parseRecentSearchItems(window.localStorage.getItem(RECENT_SEARCHES_STORAGE_KEY));
  } catch {
    return [];
  }
}

function saveStoredRecentItems(entries: RecentSearchItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(RECENT_SEARCHES_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

export function SearchModal({
  isOpen,
  items,
  initialQuery = '',
  onClose,
  onSelectItem,
}: SearchModalProps) {
  const [query, setQuery] = useState('');
  const [recentItems, setRecentItems] = useState<RecentSearchItem[]>(loadStoredRecentItems);
  const [remoteResults, setRemoteResults] = useState<MediaItem[]>([]);
  const [searchingRemote, setSearchingRemote] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === RECENT_SEARCHES_STORAGE_KEY) {
        setRecentItems(parseRecentSearchItems(event.newValue));
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    if (initialQuery) {
      setQuery(initialQuery);
    }
    setRecentItems(loadStoredRecentItems());
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 30);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.clearTimeout(timer);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, initialQuery, onClose]);

  const trimmed = query.trim();

  // Instant match against already-loaded catalog
  const localMatches = useMemo(() => {
    if (!trimmed) return [];
    return searchCatalog(items, trimmed);
  }, [items, trimmed]);

  // Debounced live TMDB search to discover titles beyond the initial catalog
  useEffect(() => {
    if (!isOpen || trimmed.length < 2) {
      setRemoteResults([]);
      setSearchingRemote(false);
      setSearchError(null);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setSearchingRemote(true);
      setSearchError(null);
      catalogService
        .searchTitles(trimmed, controller.signal)
        .then((payload) => {
          if (!controller.signal.aborted) {
            setRemoteResults(payload.items);
          }
        })
        .catch((err) => {
          if (!controller.signal.aborted) {
            setSearchError(err instanceof Error ? err.message : 'Live search failed.');
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setSearchingRemote(false);
          }
        });
    }, 280);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [isOpen, trimmed]);

  const combinedResults = useMemo(() => {
    if (!trimmed) return [];
    const byId = new Map<string, MediaItem>();
    for (const item of localMatches) {
      byId.set(item.id, item);
    }
    for (const item of remoteResults) {
      if (!byId.has(item.id)) {
        byId.set(item.id, item);
      }
    }
    return sortMediaItems(Array.from(byId.values()), 'popular');
  }, [localMatches, remoteResults, trimmed]);

  const suggested = useMemo(() => sortMediaItems(items, 'popular').slice(0, 5), [items]);

  if (!isOpen) return null;

  const handleRemoveRecent = (id: string) => {
    setRecentItems((prev) => {
      const next = removeRecentSearchItem(prev, id);
      saveStoredRecentItems(next);
      return next;
    });
  };

  const handleClearRecent = () => {
    setRecentItems([]);
    saveStoredRecentItems([]);
  };

  const handleSelect = (item: MediaItem) => {
    const next = addRecentSearchItem(recentItems, item);
    saveStoredRecentItems(next);
    setRecentItems(next);
    setQuery('');
    setRemoteResults([]);
    onClose();
    onSelectItem(item);
  };

  const applyQuickGenre = (genre: Genre) => {
    setQuery(genre);
    inputRef.current?.focus();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Search CineZick catalog"
      className="fixed inset-0 z-50 flex flex-col bg-[#101116]/96 backdrop-blur-xl animate-backdrop-in"
    >
      {/* Top search bar */}
      <div className="border-b border-[#262936]">
        <div className="mx-auto flex max-w-[1200px] items-center gap-4 px-5 py-4 sm:px-8">
          <Search className="h-5 w-5 shrink-0 text-[#647CFF]" aria-hidden="true" />
          <label htmlFor="cinezick-search-input" className="sr-only">
            Search titles, genres, directors, or years
          </label>
          <input
            ref={inputRef}
            id="cinezick-search-input"
            type="text"
            role="searchbox"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search movies, TV series, genres, directors, or year..."
            className="h-12 w-full bg-transparent text-lg font-medium text-white placeholder-[#6E7387] focus:outline-none sm:text-xl"
            autoComplete="off"
          />
          {searchingRemote && (
            <Loader2
              className="h-4 w-4 shrink-0 animate-spin text-[#647CFF]"
              aria-label="Searching TMDB"
            />
          )}
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setRemoteResults([]);
                inputRef.current?.focus();
              }}
              aria-label="Clear search query"
              className="flex h-9 items-center rounded-full px-3.5 text-xs font-medium text-[#989DB0] hover:bg-[#191B23] hover:text-white cursor-pointer whitespace-nowrap"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#262936] bg-[#191B23] text-[#D6D9E6] transition-colors hover:border-[#647CFF] hover:text-white cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#647CFF]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Scrollable results area */}
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-[1200px] px-5 py-8 sm:px-8 animate-modal-in">
          {!trimmed ? (
            <div className="space-y-10">
              {recentItems.length > 0 && (
                <div>
                  <div className="flex items-center justify-between gap-4">
                    <h2 className="flex items-center gap-2 text-xs font-medium tracking-[0.04em] text-[#989DB0]">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Recent Searches</span>
                    </h2>
                    <button
                      type="button"
                      onClick={handleClearRecent}
                      className="text-xs font-medium text-[#989DB0] transition-colors hover:text-white cursor-pointer whitespace-nowrap"
                    >
                      Clear All
                    </button>
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {recentItems.map((entry) => {
                      const item = recentItemToMediaItem(entry);
                      const typeLabel = entry.type === 'tv' ? 'Series' : 'Movie';
                      return (
                        <div
                          key={entry.id}
                          className="group relative flex items-center overflow-hidden rounded-xl border border-[#262936] bg-[#191B23] transition-colors hover:border-[#647CFF]/65"
                        >
                          <button
                            type="button"
                            onClick={() => handleSelect(item)}
                            className="flex min-w-0 flex-1 items-center gap-3 p-2 pr-9 text-left cursor-pointer"
                          >
                            <div className="h-14 w-10 shrink-0 overflow-hidden rounded-md bg-[#101116]">
                              <PosterArtwork item={item} variant="poster" />
                            </div>
                            <div className="min-w-0">
                              <p className="truncate font-[family-name:var(--font-display)] text-sm font-semibold text-[#F2F3F7] group-hover:text-white">
                                {entry.title}
                              </p>
                              <p className="mt-0.5 text-xs text-[#989DB0] tabular-nums">
                                {entry.releaseYear ? `${entry.releaseYear} · ${typeLabel}` : typeLabel}
                              </p>
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveRecent(entry.id)}
                            aria-label={`Remove ${entry.title} from recent searches`}
                            className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-[#6E7387] transition-colors hover:bg-white/[0.08] hover:text-white cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <h2 className="text-xs font-medium tracking-[0.04em] text-[#989DB0]">
                  Browse by Genre
                </h2>
                <div className="mt-3.5 flex flex-wrap gap-2">
                  {ALL_GENRES.map((genre) => (
                    <button
                      key={genre}
                      type="button"
                      onClick={() => applyQuickGenre(genre)}
                      className="h-9 rounded-full border border-[#262936] bg-[#191B23] px-4 text-sm font-medium text-[#D6D9E6] transition-colors hover:border-[#647CFF]/60 hover:text-white cursor-pointer whitespace-nowrap"
                    >
                      {genre}
                    </button>
                  ))}
                </div>
              </div>

              {suggested.length > 0 && (
                <div>
                  <h2 className="font-[family-name:var(--font-display)] text-lg font-semibold text-white">
                    Popular Titles
                  </h2>
                  <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5">
                    {suggested.map((item) => (
                      <MediaCard key={item.id} item={item} onSelect={handleSelect} />
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div>
              <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-[#989DB0] tabular-nums">
                  {combinedResults.length}{' '}
                  {combinedResults.length === 1 ? 'result' : 'results'} for{' '}
                  <span className="font-medium text-white">“{trimmed}”</span>
                </p>
                {searchingRemote && (
                  <span className="text-xs text-[#989DB0]">Searching TMDB...</span>
                )}
              </div>

              {searchError && (
                <div className="mb-6 rounded-xl border border-[#262936] bg-[#191B23] px-4 py-3 text-xs text-[#C7CBD9]">
                  Showing cached catalog matches. Live search unavailable: {searchError}
                </div>
              )}

              {combinedResults.length > 0 ? (
                <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                  {combinedResults.map((item) => (
                    <MediaCard key={item.id} item={item} onSelect={handleSelect} />
                  ))}
                </div>
              ) : !searchingRemote ? (
                <div className="flex flex-col items-center justify-center py-24 text-center">
                  <p className="font-[family-name:var(--font-display)] text-xl font-semibold text-white">
                    No titles found for “{trimmed}”
                  </p>
                  <p className="mt-2 max-w-md text-sm text-[#989DB0]">
                    Try searching by a different movie title, TV series, genre, director, or release
                    year.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setRemoteResults([]);
                      inputRef.current?.focus();
                    }}
                    className="mt-6 h-10 rounded-full bg-[#647CFF] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#7A8FFF] cursor-pointer"
                  >
                    Reset Search
                  </button>
                </div>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
