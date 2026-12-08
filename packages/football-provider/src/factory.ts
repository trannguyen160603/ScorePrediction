import type { FootballDataProvider } from './provider.js';
import { FootballDataProviderAdapter } from './football-data.js';
import { MockFootballDataProvider } from './mock.js';
import { ProviderUnavailableError } from './errors.js';

export type FootballProviderFactory = () => FootballDataProvider;
export function createFootballDataProvider(
  name = 'mock',
  additionalFactories: ReadonlyMap<string, FootballProviderFactory> = new Map(),
): FootballDataProvider {
  const custom = additionalFactories.get(name);
  if (custom) return custom();
  if (name === 'football-data')
    return new FootballDataProviderAdapter({
      apiKey: process.env.FOOTBALL_DATA_API_KEY ?? '',
    });
  if (name === 'mock') return new MockFootballDataProvider();
  // No fallback from a misspelled/unconfigured real provider to fabricated data.
  throw new ProviderUnavailableError(name);
}
