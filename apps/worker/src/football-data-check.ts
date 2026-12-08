import {
  createFootballDataProvider,
  FootballProviderError,
} from '@scoreprediction/football-provider';

// Read-only smoke command. Credentials stay in the backend environment.
const provider = createFootballDataProvider('football-data');
try {
  const competitions = await provider.listCompetitions();
  const teams = await provider.listTeams({ competitionExternalId: '2021' });
  let matches = 0;
  let cursor: string | undefined;
  do {
    const page = await provider.listFixtures({
      competitionExternalId: '2021',
      ...(cursor ? { cursor } : {}),
    });
    matches += page.items.length;
    cursor = page.nextCursor ?? undefined;
  } while (cursor);
  console.log(
    JSON.stringify({
      event: 'football_data.check',
      provider: provider.id,
      competitions: competitions.items.length,
      premierLeagueTeams: teams.items.length,
      premierLeagueMatches: matches,
    }),
  );
} catch (error) {
  console.error(
    JSON.stringify({
      event: 'football_data.check_failed',
      code:
        error instanceof FootballProviderError ? error.code : 'CHECK_FAILED',
    }),
  );
  process.exitCode = 1;
}
