import { createFootballDataProvider } from '@scoreprediction/football-provider';

// Manual read-only inspection: no database writes/jobs. A real provider makes network requests.
const provider = createFootballDataProvider(
  process.env.FOOTBALL_PROVIDER ?? 'mock',
);
const competitions = await provider.listCompetitions();
const fixtures = await provider.listFixtures();
const live = await provider.getLiveScores();
const final = await provider.getFinalScores();
console.log(
  JSON.stringify({
    event: 'worker.provider_info',
    provider: provider.id,
    source: fixtures.metadata.source,
    capabilities: provider.capabilities,
    competitions: competitions.items.length,
    fixtures: fixtures.items.length,
    live: live.items.length,
    finished: final.items.length,
    metadata: fixtures.metadata,
  }),
);
