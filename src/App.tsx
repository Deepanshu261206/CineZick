import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { AdFreeModal } from './components/AdFreeModal';
import { CategoryGridView } from './components/CategoryGridView';
import { CategoryRow } from './components/CategoryRow';
import { ContinueWatchingRow, type ContinueProgress } from './components/ContinueWatchingRow';
import { Footer } from './components/Footer';
import { HeroBanner } from './components/HeroBanner';
import { LoadingSkeleton, DetailLoadingSkeleton } from './components/LoadingSkeleton';
import { MediaDetailView } from './components/MediaDetailView';
import { Navbar, type NavDestination } from './components/Navbar';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PointerGlow } from './components/PointerGlow';
import { QuickPeekProvider } from './components/QuickPeekProvider';
import { ScrollToTopButton } from './components/ScrollToTopButton';
import { SearchModal } from './components/SearchModal';
import { useAdFree } from './hooks/useAdFree';
import { useCatalog } from './hooks/useCatalog';
import { useContinueWatching } from './hooks/useContinueWatching';
import { usePlaybackProgress } from './hooks/usePlaybackProgress';
import {
  formatShortRemaining,
  getPlaybackPercent,
  playbackKey,
} from './utils/playbackProgress';
import { catalogService } from './services/catalogService';
import type { CategoryId, CategorySection, Genre, MediaItem } from './types/media';
import {
  buildAppPath,
  buildDocumentTitle,
  parseAppLocation,
  type AppView,
} from './utils/appRoute';
import {
  ALL_GENRES,
  buildCategorySections,
  filterMediaItems,
  getHeroFeaturedItems,
} from './utils/catalogFilters';
import {
  entryToFallbackMediaItem,
  type ContinueWatchingEntry,
} from './utils/continueWatching';

const BACK_STACK_KEY = 'cinezick_back_stack';
const MAX_BACK_STACK = 12;

const DIRECT_GENRE_CATEGORIES = new Map<string, CategoryId>([
  ['action', 'action'],
  ['thriller', 'thriller'],
  ['horror', 'horror'],
  ['romance', 'romance'],
]);

function readBackStack(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.sessionStorage.getItem(BACK_STACK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((p): p is string => typeof p === 'string' && p.startsWith('/'));
  } catch {
    return [];
  }
}

function writeBackStack(stack: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(BACK_STACK_KEY, JSON.stringify(stack.slice(-MAX_BACK_STACK)));
  } catch {
    // Ignore privacy-mode or quota errors
  }
}

function pushBackStack(path: string): void {
  if (!path.startsWith('/')) return;
  const stack = readBackStack();
  if (stack[stack.length - 1] !== path) {
    stack.push(path);
    writeBackStack(stack);
  }
}

function popBackStackTarget(currentPath: string): string | null {
  const stack = readBackStack();
  while (stack.length > 0) {
    const candidate = stack.pop();
    if (candidate && candidate !== currentPath && candidate.startsWith('/')) {
      writeBackStack(stack);
      return candidate;
    }
  }
  writeBackStack(stack);
  return null;
}

function mapRawGenreToCatalogGenre(raw: string): Genre | null {
  const lower = raw.trim().toLowerCase();
  if (lower === 'science fiction' || lower === 'sci-fi & fantasy' || lower === 'sci-fi') {
    return 'Sci-Fi';
  }
  if (lower === 'action & adventure') return 'Action';
  const exact = ALL_GENRES.find((g) => g.toLowerCase() === lower);
  return exact ?? null;
}

function getInitialView(): AppView {
  if (typeof window === 'undefined') return { kind: 'home' };
  return parseAppLocation(window.location.pathname, window.location.search);
}

export default function App() {
  const { items: catalog, status, error, retry, mergeEnrichedItem } = useCatalog();
  const {
    entries: continueEntries,
    recordWatched,
    updateEpisodeName,
    removeEntry,
    clearAll: clearContinueWatching,
  } = useContinueWatching();

  const { progressMap: playbackMap } = usePlaybackProgress();
  const [cwDurationMap, setCwDurationMap] = useState<Record<string, number>>({});
  const hydratedDurationKeysRef = useRef<Set<string>>(new Set());

  // When bingeapi.st sends watch time without duration, resolve the real TMDB movie/episode runtime
  useEffect(() => {
    const missing = continueEntries.filter((entry) => {
      const seasonNum = entry.type === 'tv' ? (entry.season ?? 1) : undefined;
      const epNum = entry.type === 'tv' ? (entry.episode ?? 1) : undefined;
      const key = playbackKey(entry.id, seasonNum, epNum);
      const record = playbackMap[key];
      if (!record || record.completed || record.currentTime <= 0 || record.duration > 0) {
        return false;
      }
      if (hydratedDurationKeysRef.current.has(key)) return false;
      return /^tmdb-(?:movie|tv)-\d+$/i.test(entry.id);
    });
    if (missing.length === 0) return;

    let cancelled = false;
    for (const entry of missing) {
      const seasonNum = entry.type === 'tv' ? (entry.season ?? 1) : undefined;
      const epNum = entry.type === 'tv' ? (entry.episode ?? 1) : undefined;
      const key = playbackKey(entry.id, seasonNum, epNum);
      hydratedDurationKeysRef.current.add(key);

      const resolveDuration = async (): Promise<number | null> => {
        if (entry.type === 'tv' && seasonNum !== undefined && epNum !== undefined) {
          const seasonPayload = await catalogService
            .getSeasonEpisodes(entry.id, seasonNum)
            .catch(() => null);
          const epRuntime = seasonPayload?.episodes?.find((e) => e.episodeNumber === epNum)?.runtimeMinutes;
          if (epRuntime && epRuntime > 0) return epRuntime * 60;
        }
        const detailed = await catalogService.getTitleById(entry.id).catch(() => null);
        if (detailed?.runtimeMinutes && detailed.runtimeMinutes > 0) {
          return detailed.runtimeMinutes * 60;
        }
        return null;
      };

      void resolveDuration().then((seconds) => {
        if (cancelled) return;
        if (seconds && seconds > 0) {
          setCwDurationMap((prev) => (prev[key] === seconds ? prev : { ...prev, [key]: seconds }));
        } else {
          hydratedDurationKeysRef.current.delete(key);
        }
      });
    }

    return () => {
      cancelled = true;
    };
  }, [continueEntries, playbackMap]);

  const {
    state: adFreeState,
    configured: adFreeConfigured,
    unlock: unlockAdFree,
    disable: disableAdFree,
  } = useAdFree();

  const sections = useMemo(() => buildCategorySections(catalog), [catalog]);
  const heroItems = useMemo(() => getHeroFeaturedItems(catalog, 5), [catalog]);
  const allMovies = useMemo(() => filterMediaItems(catalog, { type: 'movie' }), [catalog]);
  const allTvShows = useMemo(() => filterMediaItems(catalog, { type: 'tv' }), [catalog]);
  const resumeMap = useMemo(() => {
    const map: Record<string, { season?: number; episode?: number }> = {};
    for (const entry of continueEntries) {
      map[entry.id] = { season: entry.season, episode: entry.episode };
    }
    return map;
  }, [continueEntries]);

  const [view, setView] = useState<AppView>(getInitialView);
  const [searchOpen, setSearchOpen] = useState(false);
  const [adFreeModalOpen, setAdFreeModalOpen] = useState(false);
  const [searchInitialQuery, setSearchInitialQuery] = useState('');
  const [deepLinkLoadingId, setDeepLinkLoadingId] = useState<string | null>(null);
  const [deepLinkFailedId, setDeepLinkFailedId] = useState<string | null>(null);
  const [isNavigating, setIsNavigating] = useState(false);
  const navTimerRef = useRef<number | null>(null);
  const navSafetyTimerRef = useRef<number | null>(null);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const clearNavTimers = useCallback(() => {
    if (navTimerRef.current !== null) {
      window.clearTimeout(navTimerRef.current);
      navTimerRef.current = null;
    }
    if (navSafetyTimerRef.current !== null) {
      window.clearTimeout(navSafetyTimerRef.current);
      navSafetyTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    const resetNavigationOverlay = () => {
      clearNavTimers();
      setIsNavigating(false);
    };
    window.addEventListener('pageshow', resetNavigationOverlay);
    window.addEventListener('pagehide', resetNavigationOverlay);
    return () => {
      window.removeEventListener('pageshow', resetNavigationOverlay);
      window.removeEventListener('pagehide', resetNavigationOverlay);
      clearNavTimers();
    };
  }, [clearNavTimers]);

  const navigateTo = useCallback(
    (nextView: AppView, options?: { replace?: boolean; skipStack?: boolean }) => {
      const nextPath = buildAppPath(nextView);
      const currentPath = `${window.location.pathname}${window.location.search}`;
      if (currentPath !== nextPath) {
        if (!options?.replace && !options?.skipStack) {
          pushBackStack(currentPath);
        }
        setIsNavigating(true);
        clearNavTimers();
        // Safety fallback so the loading overlay can never remain stuck if navigation is cancelled
        navSafetyTimerRef.current = window.setTimeout(() => {
          setIsNavigating(false);
        }, 2500);
        navTimerRef.current = window.setTimeout(() => {
          if (options?.replace) {
            window.location.replace(nextPath);
          } else {
            window.location.assign(nextPath);
          }
        }, 40);
        return;
      }
      setView(nextView);
      scrollToTop();
    },
    [clearNavTimers]
  );

  // Keep view synced with browser Back / Forward buttons
  useEffect(() => {
    const onPopState = () => {
      clearNavTimers();
      setIsNavigating(false);
      setView(parseAppLocation(window.location.pathname, window.location.search));
      scrollToTop();
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [clearNavTimers]);

  // Keyboard shortcut: "/" opens Search
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isEditable =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;
      if (event.key === '/' && !isEditable && !searchOpen) {
        event.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [searchOpen]);

  const activeItem =
    view.kind === 'detail'
      ? catalog.find((item) => item.id === view.itemId) ??
        (() => {
          const saved = continueEntries.find((entry) => entry.id === view.itemId);
          return saved ? entryToFallbackMediaItem(saved) : null;
        })()
      : null;

  // Fetch title metadata directly when user refreshes or opens a deep /title/:id URL not yet in catalog
  useEffect(() => {
    if (view.kind !== 'detail' || activeItem) {
      setDeepLinkLoadingId(null);
      setDeepLinkFailedId(null);
      return;
    }

    let cancelled = false;
    setDeepLinkLoadingId(view.itemId);
    setDeepLinkFailedId(null);

    catalogService
      .getTitleById(view.itemId)
      .then((detailed) => {
        if (cancelled) return;
        if (detailed) {
          mergeEnrichedItem(detailed);
        } else {
          setDeepLinkFailedId(view.itemId);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setDeepLinkFailedId(view.itemId);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setDeepLinkLoadingId(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [view, activeItem, mergeEnrichedItem]);

  const handleNavigate = useCallback(
    (destination: NavDestination) => {
      navigateTo({ kind: destination });
    },
    [navigateTo]
  );

  const handleSelectItem = useCallback(
    (item: MediaItem) => {
      mergeEnrichedItem(item);
      navigateTo({ kind: 'detail', itemId: item.id, autoPlay: false });
    },
    [mergeEnrichedItem, navigateTo]
  );

  const handleWatchNowFromHero = useCallback(
    (item: MediaItem) => {
      const saved = resumeMap[item.id];
      const nextSeason = saved?.season ?? 1;
      const nextEpisode = saved?.episode ?? 1;
      mergeEnrichedItem(item);
      recordWatched(
        item,
        item.type === 'tv' ? { season: nextSeason, episode: nextEpisode } : undefined
      );
      navigateTo({
        kind: 'detail',
        itemId: item.id,
        autoPlay: true,
        initialSeason: nextSeason,
        initialEpisode: nextEpisode,
      });
    },
    [resumeMap, mergeEnrichedItem, recordWatched, navigateTo]
  );

  const handleResumeEntry = useCallback(
    (entry: ContinueWatchingEntry) => {
      const catalogMatch = catalog.find((item) => item.id === entry.id);
      const itemToOpen = catalogMatch ?? entryToFallbackMediaItem(entry);
      mergeEnrichedItem(itemToOpen);
      recordWatched(itemToOpen, {
        season: entry.season,
        episode: entry.episode,
        episodeName: entry.episodeName,
      });
      navigateTo({
        kind: 'detail',
        itemId: entry.id,
        autoPlay: true,
        initialSeason: entry.season ?? 1,
        initialEpisode: entry.episode ?? 1,
      });
    },
    [catalog, mergeEnrichedItem, recordWatched, navigateTo]
  );

  const getContinueProgress = useCallback(
    (entry: ContinueWatchingEntry): ContinueProgress | null => {
      const key =
        entry.type === 'tv'
          ? playbackKey(entry.id, entry.season ?? 1, entry.episode ?? 1)
          : playbackKey(entry.id);
      const record = playbackMap[key];
      const catalogMatch = catalog.find((c) => c.id === entry.id);
      const fallbackDurationSeconds =
        cwDurationMap[key] ??
        (catalogMatch?.runtimeMinutes && catalogMatch.runtimeMinutes > 0
          ? catalogMatch.runtimeMinutes * 60
          : undefined);
      const percent = getPlaybackPercent(record, fallbackDurationSeconds);
      if (percent === null || !record) return null;
      return {
        percent,
        label: formatShortRemaining(record),
      };
    },
    [catalog, cwDurationMap, playbackMap]
  );

  const handleWatchProgress = useCallback(
    (
      item: MediaItem,
      progress?: {
        season?: number;
        episode?: number;
        episodeName?: string;
        totalEpisodes?: number;
        seasonEpisodeCount?: number;
      }
    ) => {
      recordWatched(item, progress);
      const nextDetail: AppView = {
        kind: 'detail',
        itemId: item.id,
        autoPlay: true,
        initialSeason: progress?.season,
        initialEpisode: progress?.episode,
      };
      const nextPath = buildAppPath(nextDetail);
      const currentPath = `${window.location.pathname}${window.location.search}`;
      if (currentPath !== nextPath && window.location.pathname.startsWith('/title/')) {
        window.history.replaceState(null, '', nextPath);
      }
      document.title = buildDocumentTitle(nextDetail, {
        itemTitle: item.title,
        itemReleaseYear: item.releaseYear,
        itemType: item.type,
        isPlaying: true,
        season: progress?.season,
        episode: progress?.episode,
      });
    },
    [recordWatched]
  );

  const handleViewAll = useCallback(
    (section: CategorySection) => {
      navigateTo({ kind: 'category', categoryId: section.id });
    },
    [navigateTo]
  );

  const handleOpenSearchWithQuery = useCallback((initialQuery: string) => {
    setSearchInitialQuery(initialQuery.trim());
    setSearchOpen(true);
  }, []);

  const handleSelectGenre = useCallback(
    (genreLabel: string, mediaType: MediaItem['type']) => {
      const normalized = genreLabel.trim().toLowerCase();
      const categoryId = DIRECT_GENRE_CATEGORIES.get(normalized);
      if (categoryId) {
        navigateTo({ kind: 'category', categoryId });
        return;
      }

      const catalogGenre = mapRawGenreToCatalogGenre(genreLabel);
      if (catalogGenre) {
        navigateTo({
          kind: mediaType === 'tv' ? 'tv' : 'movies',
          initialGenre: catalogGenre,
        });
        return;
      }

      // Unmapped raw genres (e.g. Adventure, Comedy, Fantasy) open live search pre-filled
      handleOpenSearchWithQuery(genreLabel);
    },
    [navigateTo, handleOpenSearchWithQuery]
  );

  const handleBackFromDetail = useCallback(() => {
    const currentPath = `${window.location.pathname}${window.location.search}`;
    const stackedTarget = popBackStackTarget(currentPath);
    if (stackedTarget) {
      navigateTo(parseAppLocation(
        stackedTarget.split('?')[0] || '/',
        stackedTarget.includes('?') ? `?${stackedTarget.split('?')[1]}` : ''
      ), { replace: true, skipStack: true });
      return;
    }

    if (document.referrer && document.referrer.startsWith(window.location.origin)) {
      try {
        const refUrl = new URL(document.referrer);
        const refPath = `${refUrl.pathname}${refUrl.search}`;
        if (refPath !== currentPath) {
          navigateTo(parseAppLocation(refUrl.pathname, refUrl.search), {
            replace: true,
            skipStack: true,
          });
          return;
        }
      } catch {
        // Fall through to home
      }
    }

    navigateTo({ kind: 'home' }, { replace: true, skipStack: true });
  }, [navigateTo]);

  const activeCategory =
    view.kind === 'category'
      ? sections.find((section) => section.id === view.categoryId) ?? null
      : null;

  useEffect(() => {
    document.title = buildDocumentTitle(view, {
      categoryTitle: activeCategory?.title,
      itemTitle: activeItem?.title,
      itemReleaseYear: activeItem?.releaseYear,
      itemType: activeItem?.type,
      isPlaying: view.kind === 'detail' ? view.autoPlay : false,
      season: view.kind === 'detail' ? view.initialSeason : undefined,
      episode: view.kind === 'detail' ? view.initialEpisode : undefined,
      notFound: view.kind === 'detail' && !activeItem && !deepLinkLoadingId && Boolean(deepLinkFailedId),
    });
  }, [view, activeCategory, activeItem, deepLinkLoadingId, deepLinkFailedId]);

  return (
    <QuickPeekProvider
      onSelectItem={handleSelectItem}
      onWatchNow={handleWatchNowFromHero}
      onEnriched={mergeEnrichedItem}
    >
      <div className="flex min-h-screen flex-col bg-[#101116] text-[#F2F3F7]">
      <Navbar
        activeRoute={view.kind}
        onNavigate={handleNavigate}
        onOpenSearch={() => setSearchOpen(true)}
      />

      <main className="flex-1 pt-[76px] sm:pt-[80px]">
        {view.kind === 'detail' && activeItem && (
          <MediaDetailView
            item={activeItem}
            allItems={catalog}
            initialOpenPlayer={view.autoPlay}
            initialSeason={view.initialSeason}
            initialEpisode={view.initialEpisode}
            resumeEntry={resumeMap[activeItem.id] ?? null}
            onBack={handleBackFromDetail}
            onSelectItem={handleSelectItem}
            onSelectGenre={handleSelectGenre}
            onSearchQuery={handleOpenSearchWithQuery}
            onEnriched={mergeEnrichedItem}
            onWatchProgress={handleWatchProgress}
            onEpisodeNameResolved={updateEpisodeName}
          />
        )}

        {view.kind === 'detail' && !activeItem && deepLinkLoadingId && (
          <DetailLoadingSkeleton />
        )}

        {view.kind === 'detail' && !activeItem && !deepLinkLoadingId && deepLinkFailedId && (
          <section
            aria-label="Title not found"
            className="mx-auto flex min-h-[70vh] max-w-xl flex-col items-center justify-center px-5 pt-12 pb-20 text-center"
          >
            <h1 className="font-[family-name:var(--font-display)] text-2xl font-bold text-white sm:text-3xl">
              Title not found
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#989DB0]">
              We couldn't load that title right now. It may have been removed or is temporarily unavailable.
            </p>
            <button
              type="button"
              onClick={() => handleNavigate('home')}
              className="mt-7 inline-flex h-11 items-center gap-2 rounded-full bg-[#647CFF] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#7A8FFF] cursor-pointer"
            >
              Back to Home
            </button>
          </section>
        )}

        {view.kind !== 'detail' && status === 'loading' && catalog.length === 0 && (
          <LoadingSkeleton />
        )}

        {view.kind !== 'detail' && status === 'error' && catalog.length === 0 && (
          <section
            aria-label="Metadata error"
            className="mx-auto flex min-h-[75vh] max-w-xl flex-col items-center justify-center px-5 pt-12 pb-20 text-center"
          >
            <h1 className="font-[family-name:var(--font-display)] text-2xl font-bold text-white sm:text-3xl">
              Unable to load catalog metadata
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#989DB0]">
              {error || 'TMDB could not be reached right now. Please try again.'}
            </p>
            <button
              type="button"
              onClick={() => void retry()}
              className="mt-7 inline-flex h-11 items-center gap-2 rounded-full bg-[#647CFF] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#7A8FFF] cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </section>
        )}

        {view.kind !== 'detail' && status !== 'loading' && catalog.length > 0 && (
          <>
            {view.kind === 'home' && heroItems.length > 0 && (
              <div className="pb-10">
                <HeroBanner
                  items={heroItems}
                  resumeMap={resumeMap}
                  onWatchNow={handleWatchNowFromHero}
                  onSelect={handleSelectItem}
                />

                <div className="relative z-10 mt-12 space-y-14 sm:mt-14 sm:space-y-16 lg:space-y-[72px]">
                  <ContinueWatchingRow
                    entries={continueEntries}
                    getProgress={getContinueProgress}
                    onResume={handleResumeEntry}
                    onRemove={removeEntry}
                    onClearAll={clearContinueWatching}
                  />

                  {sections.map((section) => (
                    <CategoryRow
                      key={section.id}
                      section={section}
                      onSelectItem={handleSelectItem}
                      onViewAll={handleViewAll}
                    />
                  ))}
                </div>
              </div>
            )}

            {view.kind === 'movies' && (
              <CategoryGridView
                key={`movies-${view.initialGenre ?? 'all'}`}
                title="Movies"
                description="Browse popular, trending, and top-rated feature films from TMDB."
                items={allMovies}
                initialGenre={view.initialGenre}
                onSelectItem={handleSelectItem}
              />
            )}

            {view.kind === 'tv' && (
              <CategoryGridView
                key={`tv-${view.initialGenre ?? 'all'}`}
                title="TV Shows"
                description="Discover popular and trending television series from TMDB."
                items={allTvShows}
                initialGenre={view.initialGenre}
                onSelectItem={handleSelectItem}
              />
            )}

            {view.kind === 'category' && activeCategory && (
              <CategoryGridView
                key={activeCategory.id}
                title={activeCategory.title}
                description={activeCategory.description}
                items={activeCategory.items}
                showRanks={activeCategory.showRanks}
                showGenreFilter={
                  activeCategory.id !== 'action' &&
                  activeCategory.id !== 'thriller' &&
                  activeCategory.id !== 'horror' &&
                  activeCategory.id !== 'romance'
                }
                onSelectItem={handleSelectItem}
                onBack={() => handleNavigate('home')}
              />
            )}
          </>
        )}
      </main>

      <Footer
        adFreeState={adFreeState}
        onNavigate={handleNavigate}
        onOpenSearch={() => {
          setSearchInitialQuery('');
          setSearchOpen(true);
        }}
        onOpenAdFree={() => setAdFreeModalOpen(true)}
        onDisableAdFree={disableAdFree}
      />

      <AdFreeModal
        isOpen={adFreeModalOpen}
        adFreeState={adFreeState}
        configured={adFreeConfigured}
        onClose={() => setAdFreeModalOpen(false)}
        onUnlock={unlockAdFree}
        onDisable={disableAdFree}
      />

      <SearchModal
        isOpen={searchOpen}
        items={catalog}
        initialQuery={searchInitialQuery}
        onClose={() => {
          setSearchOpen(false);
          setSearchInitialQuery('');
        }}
        onSelectItem={handleSelectItem}
      />

      <ScrollToTopButton />
      <PointerGlow />

      {isNavigating && (
        <div
          role="status"
          aria-live="polite"
          aria-label="Loading page"
          className="fixed inset-0 z-[60] flex flex-col items-center justify-center gap-4 bg-[#101116]"
        >
          <div className="font-[family-name:var(--font-display)] text-2xl font-bold tracking-[0.06em] text-[#F2F3F7]">
            <span>Cine</span>
            <span className="text-[#647CFF]">Zick</span>
          </div>
          <div
            aria-hidden="true"
            className="h-7 w-7 animate-spin rounded-full border-[2.5px] border-white/15 border-t-[#647CFF]"
          />
        </div>
      )}
      <OfflineIndicator />
    </div>
    </QuickPeekProvider>
  );
}
