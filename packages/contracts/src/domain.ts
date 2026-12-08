import { z } from 'zod';

// Int64 wire values are decimal strings: JSON numbers cannot represent every Int64.
export const int64Schema = z
  .string()
  .regex(/^(0|[1-9][0-9]*)$/)
  .refine(
    (value) =>
      /^(0|[1-9][0-9]*)$/.test(value) && BigInt(value) <= 9223372036854775807n,
    'Int64 overflow',
  );
export const positiveInt64Schema = int64Schema.refine(
  (value) => /^[1-9][0-9]*$/.test(value) && BigInt(value) > 0n,
  'Must be positive',
);
export const sportSchema = z.enum(['football']);
export const matchStatusSchema = z.enum([
  'upcoming',
  'live',
  'finished',
  'postponed',
  'cancelled',
]);
export const providerPeriodSchema = z.enum([
  'notStarted',
  'firstHalf',
  'halftime',
  'secondHalf',
  'finished',
]);
export const bettingStatusSchema = z.enum([
  'open',
  'locked',
  'suspended',
  'settled',
]);
export const resultSourceSchema = z.enum(['api', 'manualOverride']);
export const resultTypeSchema = z.enum([
  'exactScore',
  'otherScore',
  'cancelled',
  'undecided',
]);
export const oddSourceSchema = z.enum(['manual', 'template', 'ocr']);
export const payoutRoundingModeSchema = z.enum(['halfUp', 'down', 'up']);
export const betStatusSchema = z.enum(['pending', 'won', 'lost', 'voided']);
export const reportFormatSchema = z.enum(['xlsx', 'csv']);
export const reportStatusSchema = z.enum([
  'queued',
  'generating',
  'completed',
  'failed',
]);
export const syncJobTypeSchema = z.enum([
  'competitions',
  'fixtures',
  'liveScores',
  'finalScores',
  'settlement',
  'dailyReport',
  'tokenCleanup',
]);
export const syncJobStatusSchema = z.enum([
  'queued',
  'running',
  'completed',
  'failed',
  'deadLetter',
]);
export const membershipRoleSchema = z.enum(['owner', 'admin', 'viewer']);

export const workspaceDTOSchema = z.strictObject({
  timezone: z.string().optional(),
  id: z.uuid(),
  version: z.number().int().min(1).max(2147483647),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  deletedAt: z.iso.datetime().nullable(),
  name: z.string().trim().min(1).max(255),
  createdByAdminId: z.uuid().nullable(),
  updatedByAdminId: z.uuid().nullable(),
});
export type WorkspaceDTO = z.infer<typeof workspaceDTOSchema>;

export const adminProfileDTOSchema = z.strictObject({
  updatedByAdminId: z.uuid().nullable(),
  id: z.uuid(),
  version: z.number().int().min(1).max(2147483647),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  deletedAt: z.iso.datetime().nullable(),
  email: z.email(),
  displayName: z.string().trim().min(1).max(255),
  lastSeenAt: z.iso.datetime().nullable(),
});
export type AdminProfileDTO = z.infer<typeof adminProfileDTOSchema>;

export const membershipDTOSchema = z.strictObject({
  id: z.uuid(),
  version: z.number().int().min(1).max(2147483647),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  deletedAt: z.iso.datetime().nullable(),
  workspaceId: z.uuid(),
  createdByAdminId: z.uuid().nullable(),
  updatedByAdminId: z.uuid().nullable(),
  adminId: z.uuid(),
  role: membershipRoleSchema,
});
export type MembershipDTO = z.infer<typeof membershipDTOSchema>;

export const leagueDTOSchema = z.strictObject({
  id: z.uuid(),
  version: z.number().int().min(1).max(2147483647),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  deletedAt: z.iso.datetime().nullable(),
  workspaceId: z.uuid(),
  createdByAdminId: z.uuid().nullable(),
  updatedByAdminId: z.uuid().nullable(),
  name: z.string().trim().min(1).max(255),
  season: z.string().max(10000).nullable(),
  sport: sportSchema,
  isFollowed: z.boolean(),
  iconName: z.string().max(10000).nullable(),
  isArchived: z.boolean(),
  provider: z.string().trim().min(1).max(255).nullable(),
  externalId: z.string().trim().min(1).max(255).nullable(),
});
export type LeagueDTO = z.infer<typeof leagueDTOSchema>;

export const teamDTOSchema = z.strictObject({
  id: z.uuid(),
  version: z.number().int().min(1).max(2147483647),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  deletedAt: z.iso.datetime().nullable(),
  workspaceId: z.uuid(),
  createdByAdminId: z.uuid().nullable(),
  updatedByAdminId: z.uuid().nullable(),
  name: z.string().trim().min(1).max(255),
  logoUrl: z.url().nullable(),
  provider: z.string().trim().min(1).max(255).nullable(),
  externalId: z.string().trim().min(1).max(255).nullable(),
});
export type TeamDTO = z.infer<typeof teamDTOSchema>;

export const matchDTOSchema = z.strictObject({
  id: z.uuid(),
  version: z.number().int().min(1).max(2147483647),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  deletedAt: z.iso.datetime().nullable(),
  workspaceId: z.uuid(),
  createdByAdminId: z.uuid().nullable(),
  updatedByAdminId: z.uuid().nullable(),
  leagueId: z.uuid().nullable(),
  homeTeamId: z.uuid().nullable(),
  awayTeamId: z.uuid().nullable(),
  homeTeam: z.string().trim().min(1).max(255),
  awayTeam: z.string().trim().min(1).max(255),
  matchDate: z.iso.datetime(),
  provider: z.string().trim().min(1).max(255).nullable(),
  externalId: z.string().trim().min(1).max(255).nullable(),
  matchStatus: matchStatusSchema,
  bettingStatus: bettingStatusSchema,
  providerPeriod: providerPeriodSchema,
  providerLastUpdatedAt: z.iso.datetime().nullable(),
  isExtraTime: z.boolean(),
  isPenaltyShootout: z.boolean(),
  actualHomeScore: z.number().int().min(0).max(2147483647).nullable(),
  actualAwayScore: z.number().int().min(0).max(2147483647).nullable(),
  providerHomeScoreRaw: z.number().int().min(0).max(2147483647).nullable(),
  providerAwayScoreRaw: z.number().int().min(0).max(2147483647).nullable(),
  providerResultConfidence: z.number().min(0).max(1).nullable(),
  resultSource: resultSourceSchema,
  resultSyncedAt: z.iso.datetime().nullable(),
  resultType: resultTypeSchema,
  settledAt: z.iso.datetime().nullable(),
  notes: z.string().max(10000).nullable(),
});
export type MatchDTO = z.infer<typeof matchDTOSchema>;

export const scoreOddDTOSchema = z
  .strictObject({
    id: z.uuid(),
    version: z.number().int().min(1).max(2147483647),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
    deletedAt: z.iso.datetime().nullable(),
    workspaceId: z.uuid(),
    createdByAdminId: z.uuid().nullable(),
    updatedByAdminId: z.uuid().nullable(),
    matchId: z.uuid(),
    homeScore: z.number().int().min(0).max(2147483647).nullable(),
    awayScore: z.number().int().min(0).max(2147483647).nullable(),
    isOtherScore: z.boolean(),
    multiplier: positiveInt64Schema,
    multiplierScale: z.literal(100),
    displayOrder: z.number().int().min(0).max(2147483647),
    source: oddSourceSchema,
    sourceConfidence: z.number().min(0).max(1).nullable(),
    isActive: z.boolean(),
  })
  .superRefine((value, context) => {
    const valid = value.isOtherScore
      ? value.homeScore === null && value.awayScore === null
      : value.homeScore !== null && value.awayScore !== null;
    if (!valid)
      context.addIssue({
        code: 'custom',
        path: ['homeScore'],
        message: 'Invalid exact/other score shape',
      });
  });
export type ScoreOddDTO = z.infer<typeof scoreOddDTOSchema>;

export const playerDTOSchema = z.strictObject({
  id: z.uuid(),
  version: z.number().int().min(1).max(2147483647),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  deletedAt: z.iso.datetime().nullable(),
  workspaceId: z.uuid(),
  createdByAdminId: z.uuid().nullable(),
  updatedByAdminId: z.uuid().nullable(),
  name: z.string().trim().min(1).max(255),
  normalizedName: z.string().trim().min(1).max(255),
  note: z.string().max(10000).nullable(),
  isArchived: z.boolean(),
});
export type PlayerDTO = z.infer<typeof playerDTOSchema>;

export const betEntryDTOSchema = z.strictObject({
  id: z.uuid(),
  version: z.number().int().min(1).max(2147483647),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  deletedAt: z.iso.datetime().nullable(),
  workspaceId: z.uuid(),
  createdByAdminId: z.uuid().nullable(),
  updatedByAdminId: z.uuid().nullable(),
  matchId: z.uuid(),
  scoreOddId: z.uuid(),
  playerId: z.uuid(),
  coins: positiveInt64Schema,
  multiplierSnapshot: positiveInt64Schema,
  multiplierScale: z.literal(100),
  payoutRoundingMode: payoutRoundingModeSchema,
  scoreLabelSnapshot: z.string().trim().min(1).max(255),
  status: betStatusSchema,
  settledPayout: int64Schema.nullable(),
  note: z.string().max(10000).nullable(),
});
export type BetEntryDTO = z.infer<typeof betEntryDTOSchema>;

export const auditEventDTOSchema = z.strictObject({
  updatedByAdminId: z.uuid().nullable(),
  id: z.uuid(),
  version: z.number().int().min(1).max(2147483647),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  deletedAt: z.iso.datetime().nullable(),
  workspaceId: z.uuid().nullable(),
  actorId: z.uuid().nullable(),
  action: z.string().trim().min(1).max(255),
  entityType: z.string().trim().min(1).max(255),
  entityId: z.uuid().nullable(),
  summary: z.string().max(10000),
  before: z.json().nullable(),
  after: z.json().nullable(),
});
export type AuditEventDTO = z.infer<typeof auditEventDTOSchema>;

export const dailyReportExportDTOSchema = z.strictObject({
  id: z.uuid(),
  version: z.number().int().min(1).max(2147483647),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  deletedAt: z.iso.datetime().nullable(),
  workspaceId: z.uuid(),
  createdByAdminId: z.uuid().nullable(),
  updatedByAdminId: z.uuid().nullable(),
  reportDate: z.iso.date(),
  timezone: z.string().refine((value) => {
    try {
      new Intl.DateTimeFormat('en', { timeZone: value });
      return true;
    } catch {
      return false;
    }
  }, 'Invalid IANA timezone'),
  fileFormat: reportFormatSchema,
  generatedAt: z.iso.datetime().nullable(),
  generatedByAdminId: z.uuid().nullable(),
  snapshotVersion: z.string().trim().min(1).max(255),
  fileChecksum: z.string().max(10000).nullable(),
  status: reportStatusSchema,
  errorCode: z.string().max(10000).nullable(),
});
export type DailyReportExportDTO = z.infer<typeof dailyReportExportDTOSchema>;

export const syncJobDTOSchema = z.strictObject({
  id: z.uuid(),
  version: z.number().int().min(1).max(2147483647),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  deletedAt: z.iso.datetime().nullable(),
  workspaceId: z.uuid(),
  createdByAdminId: z.uuid().nullable(),
  updatedByAdminId: z.uuid().nullable(),
  type: syncJobTypeSchema,
  provider: z.string().trim().min(1).max(255).nullable(),
  idempotencyKey: z.string().trim().min(1).max(255),
  status: syncJobStatusSchema,
  attempts: z.number().int().min(0).max(2147483647),
  maxAttempts: z.number().int().min(1).max(2147483647),
  availableAt: z.iso.datetime(),
  lockedAt: z.iso.datetime().nullable(),
  finishedAt: z.iso.datetime().nullable(),
  lastErrorCode: z.string().max(10000).nullable(),
  payload: z.json().nullable(),
});
export type SyncJobDTO = z.infer<typeof syncJobDTOSchema>;

export const sessionInfoDTOSchema = z.strictObject({
  updatedByAdminId: z.uuid().nullable(),
  id: z.uuid(),
  version: z.number().int().min(1).max(2147483647),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  deletedAt: z.iso.datetime().nullable(),
  adminId: z.uuid(),
  accessExpiresAt: z.iso.datetime(),
  expiresAt: z.iso.datetime(),
  revokedAt: z.iso.datetime().nullable(),
});
export type SessionInfoDTO = z.infer<typeof sessionInfoDTOSchema>;

export const createMatchInputSchema = matchDTOSchema
  .pick({
    leagueId: true,
    homeTeamId: true,
    awayTeamId: true,
    homeTeam: true,
    awayTeam: true,
    matchDate: true,
    provider: true,
    externalId: true,
  })
  .superRefine((value, context) => {
    if ((value.provider === null) !== (value.externalId === null))
      context.addIssue({
        code: 'custom',
        path: ['externalId'],
        message: 'Provider and externalId must both be present or null',
      });
    if (
      value.homeTeam.toLocaleLowerCase() === value.awayTeam.toLocaleLowerCase()
    )
      context.addIssue({
        code: 'custom',
        path: ['awayTeam'],
        message: 'Teams must be different',
      });
    if (value.homeTeamId && value.homeTeamId === value.awayTeamId)
      context.addIssue({
        code: 'custom',
        path: ['awayTeamId'],
        message: 'Teams must be different',
      });
  });
export type CreateMatchInput = z.infer<typeof createMatchInputSchema>;
export const updateMatchNotesInputSchema = z.strictObject({
  expectedVersion: z.number().int().min(1).max(2147483647),
  notes: z.string().max(10000).nullable(),
});
export const matchListQuerySchema = z
  .strictObject({
    from: z.iso.datetime().optional(),
    to: z.iso.datetime().optional(),
    matchStatus: matchStatusSchema.optional(),
    leagueId: z.uuid().optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  })
  .refine(
    (value) =>
      !value.from ||
      !value.to ||
      Date.parse(value.from) <= Date.parse(value.to),
    'Invalid date range',
  );
export const matchListResponseSchema = z.strictObject({
  items: z.array(matchDTOSchema),
  nextCursor: z.uuid().nullable(),
});
export const versionConflictSchema = z.strictObject({
  code: z.literal('VERSION_CONFLICT'),
  details: z.strictObject({
    current: matchDTOSchema,
    submitted: updateMatchNotesInputSchema,
  }),
});

// Draft request bodies. Workspace/author/version/snapshot fields are server-controlled.
const expectedVersionSchema = z.number().int().min(1).max(2147483647);
export const createLeagueInputSchema = leagueDTOSchema.pick({
  name: true,
  season: true,
  sport: true,
  isFollowed: true,
  iconName: true,
});
export const updateLeagueInputSchema = createLeagueInputSchema
  .partial()
  .extend({ expectedVersion: expectedVersionSchema });
export const createTeamInputSchema = teamDTOSchema.pick({
  name: true,
  logoUrl: true,
});
export const updateTeamInputSchema = createTeamInputSchema
  .partial()
  .extend({ expectedVersion: expectedVersionSchema });
export const createPlayerInputSchema = playerDTOSchema.pick({
  name: true,
  note: true,
});
export const updatePlayerInputSchema = createPlayerInputSchema
  .partial()
  .extend({ expectedVersion: expectedVersionSchema });
export const createScoreOddInputSchema = z
  .strictObject({
    homeScore: scoreOddDTOSchema.shape.homeScore,
    awayScore: scoreOddDTOSchema.shape.awayScore,
    isOtherScore: z.boolean(),
    multiplier: positiveInt64Schema,
    multiplierScale: z.literal(100),
    displayOrder: z.number().int().min(0).max(2147483647),
  })
  .refine(
    (value) =>
      value.isOtherScore
        ? value.homeScore === null && value.awayScore === null
        : value.homeScore !== null && value.awayScore !== null,
    'Invalid exact/other score shape',
  );
export const updateScoreOddInputSchema = z.strictObject({
  multiplier: positiveInt64Schema,
  multiplierScale: z.literal(100),
  isActive: z.boolean(),
  expectedVersion: expectedVersionSchema,
});
export const createBetEntryInputSchema = betEntryDTOSchema
  .pick({
    playerId: true,
    scoreOddId: true,
    coins: true,
    note: true,
  })
  .extend({ expectedOddVersion: expectedVersionSchema.optional() });
export const updateBetEntryInputSchema = betEntryDTOSchema
  .pick({ coins: true, note: true })
  .extend({ expectedVersion: expectedVersionSchema });
export const createDailyReportInputSchema = dailyReportExportDTOSchema.pick({
  reportDate: true,
  timezone: true,
  fileFormat: true,
});
export const createSyncJobInputSchema = syncJobDTOSchema.pick({
  type: true,
  provider: true,
  idempotencyKey: true,
  payload: true,
});
export type CreateBetEntryInput = z.infer<typeof createBetEntryInputSchema>;
