export type MediaType = 'movie' | 'tv';

export type Genre =
  | 'Action'
  | 'Thriller'
  | 'Horror'
  | 'Romance'
  | 'Sci-Fi'
  | 'Drama'
  | 'Mystery'
  | 'Crime';

export type CategoryId =
  | 'trending'
  | 'top-10'
  | 'popular-movies'
  | 'action'
  | 'thriller'
  | 'horror'
  | 'romance'
  | 'popular-tv'
  | 'recently-added';

export type ArtworkMotif =
  | 'monolith'
  | 'horizon'
  | 'aperture'
  | 'waves'
  | 'orbit'
  | 'corridor'
  | 'rain'
  | 'prism'
  | 'ridge'
  | 'eclipse'
  | 'grid'
  | 'mirror';

export interface PosterArtworkSpec {
  motif: ArtworkMotif;
  baseColor: string;
  secondaryColor: string;
  accentColor: string;
  glowColor: string;
  seed: number;
}

export interface MetadataAttribution {
  provider: string;
  providerName: string;
  entityId?: string;
  entityUrl?: string;
  licenseName: string;
  licenseUrl?: string;
}

export interface ImageAttribution {
  source: string;
  fileName: string;
  filePageUrl: string;
  licenseShortName: string;
  licenseUrl?: string;
  artist?: string;
  credit?: string;
  attributionRequired: boolean;
  commerciallyReusable: boolean;
}

export interface SeasonSummary {
  seasonNumber: number;
  name: string;
  episodeCount: number;
}

export interface EpisodeSummary {
  episodeNumber: number;
  name: string;
  overview?: string;
  runtimeMinutes?: number;
  airDate?: string;
  stillUrl?: string;
}

export interface SeasonEpisodesPayload {
  showId: string;
  seasonNumber: number;
  name: string;
  episodes: EpisodeSummary[];
}

export interface CastMember {
  name: string;
  character?: string;
  profileUrl?: string;
}

export interface MediaItem {
  id: string;
  title: string;
  type: MediaType;
  /** Exact release year when provided by the metadata source */
  releaseYear?: number;
  /** Exact ISO release/first-air date when available (e.g. "2010-07-16") */
  releaseDate?: string;
  /** Optional ingestion/update timestamp for ordering Recently Added */
  addedAt?: string;
  /** Audience rating ONLY when provided by a licensed rating source; never invented */
  rating?: number;
  runtimeMinutes?: number;
  seasons?: number;
  episodes?: number;
  seasonList?: SeasonSummary[];
  contentRating?: string;
  language?: string;
  country?: string;
  genres: Genre[];
  /** Unmapped source genre labels preserved directly from the metadata API */
  rawGenres?: string[];
  tagline?: string;
  /** Source description/synopsis when available; never fabricated */
  synopsis?: string;
  directorOrCreator?: string;
  directors?: string[];
  cast: string[];
  /** Cast entries with optional character name and TMDB portrait URL */
  castProfiles?: CastMember[];
  /** Verified commercially reusable image URL (e.g. Wikimedia Commons) */
  posterUrl?: string;
  posterAttribution?: ImageAttribution;
  /** Verified commercially reusable backdrop image URL */
  backdropUrl?: string;
  backdropAttribution?: ImageAttribution;
  /** Deterministic geometric key art used when no licensed image is available */
  artwork: PosterArtworkSpec;
  /** Real source attribution for the item's metadata (e.g. Wikidata CC0 1.0) */
  sourceAttribution?: MetadataAttribution;
  /** Real cross-language Wikipedia/Wikidata sitelink count used strictly for ranking */
  sitelinks?: number;
  /** Whether full detail enrichment (e.g. cast, country, language) has been fetched */
  isEnriched?: boolean;
  featuredHero?: boolean;
  trendingRank?: number;
  /** Daily view count from live trending source (e.g. Wikimedia Pageviews); omitted when unavailable */
  trendingViews?: number;
  /** ISO date (YYYY-MM-DD) for live trending measurement */
  trendingDate?: string;
  /** Provider name for live trending ranking (e.g. "Wikimedia Pageviews") */
  trendingSource?: string;
  topTenRank?: number;
  popularityScore: number;
}

export interface CategorySection {
  id: CategoryId;
  title: string;
  description: string;
  items: MediaItem[];
  showRanks?: boolean;
  /** True only when backed by a real, current trending signal */
  isLiveTrending?: boolean;
  trendingSourceName?: string;
  trendingDate?: string;
}

export type SortOption = 'popular' | 'rating' | 'newest' | 'title';

export interface CatalogQueryFilters {
  type?: MediaType | 'all';
  genre?: Genre | 'all';
  query?: string;
  sortBy?: SortOption;
}

export interface CatalogProviderInfo {
  id: string;
  name: string;
  licenseName: string;
  licenseUrl: string;
  imagePolicy: string;
}

export interface TrendingSourceInfo {
  id: string;
  name: string;
  licenseName: string;
  licenseUrl: string;
  asOfDate?: string;
  available: boolean;
}

export interface CatalogPayload {
  items: MediaItem[];
  provider: CatalogProviderInfo;
  trendingInfo?: TrendingSourceInfo;
  fetchedAt: string;
  fromCache: boolean;
  stale?: boolean;
}

export interface SearchPayload {
  query: string;
  items: MediaItem[];
  provider: CatalogProviderInfo;
  fetchedAt: string;
  fromCache: boolean;
}

export interface MediaCatalogProvider {
  getCatalog(options?: { forceRefresh?: boolean }): Promise<CatalogPayload>;
  getTitleById(id: string): Promise<MediaItem | null>;
  searchTitles(query: string): Promise<SearchPayload>;
}
