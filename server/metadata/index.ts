import { TmdbMetadataProvider } from './tmdbProvider.ts';
import type { ServerMetadataProvider } from './types.ts';

type ProviderFactory = () => ServerMetadataProvider;

const providerRegistry = new Map<string, ProviderFactory>([
  ['tmdb', () => new TmdbMetadataProvider()],
]);

/**
 * Allows future licensed metadata API adapters to be registered
 * without changing route handlers or UI components.
 */
export function registerMetadataProvider(id: string, factory: ProviderFactory): void {
  providerRegistry.set(id.toLowerCase(), factory);
}

let activeProvider: ServerMetadataProvider | null = null;

export function getMetadataProvider(): ServerMetadataProvider {
  if (!activeProvider) {
    const factory = providerRegistry.get('tmdb')!;
    activeProvider = factory();
  }
  return activeProvider;
}
