import type {
  CatalogPayload,
  CatalogProviderInfo,
  MediaItem,
  SearchPayload,
  SeasonEpisodesPayload,
} from '../../src/types/media.ts';

export interface ServerMetadataProvider {
  readonly info: CatalogProviderInfo;
  getCatalog(options?: { forceRefresh?: boolean }): Promise<CatalogPayload>;
  getTitleById(id: string): Promise<MediaItem | null>;
  getSeasonEpisodes(id: string, seasonNumber: number): Promise<SeasonEpisodesPayload | null>;
  searchTitles(query: string): Promise<SearchPayload>;
}
