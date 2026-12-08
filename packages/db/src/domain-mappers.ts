import type {
  AdminAccount,
  AuditEvent,
  BetEntry,
  DailyReportExport,
  League,
  Match,
  Membership,
  Player,
  ScoreOdd,
  Session,
  SyncJob,
  Team,
  Workspace,
} from '@prisma/client';
import {
  workspaceDTOSchema,
  adminProfileDTOSchema,
  membershipDTOSchema,
  leagueDTOSchema,
  teamDTOSchema,
  matchDTOSchema,
  scoreOddDTOSchema,
  playerDTOSchema,
  betEntryDTOSchema,
  auditEventDTOSchema,
  dailyReportExportDTOSchema,
  syncJobDTOSchema,
  sessionInfoDTOSchema,
} from '@scoreprediction/contracts';

export function workspaceToDTO(row: Workspace) {
  return workspaceDTOSchema.parse({
    timezone: row.timezone,
    id: row.id,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: row.deletedAt?.toISOString() ?? null,
    name: row.name,
    createdByAdminId: row.createdByAdminId,
    updatedByAdminId: row.updatedByAdminId,
  });
}

export function adminProfileToDTO(row: AdminAccount) {
  return adminProfileDTOSchema.parse({
    updatedByAdminId: row.updatedByAdminId,
    id: row.id,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: row.deletedAt?.toISOString() ?? null,
    email: row.email,
    displayName: row.displayName,
    lastSeenAt: row.lastSeenAt?.toISOString() ?? null,
  });
}

export function membershipToDTO(row: Membership) {
  return membershipDTOSchema.parse({
    id: row.id,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: row.deletedAt?.toISOString() ?? null,
    workspaceId: row.workspaceId,
    createdByAdminId: null,
    updatedByAdminId: row.updatedByAdminId,
    adminId: row.adminId,
    role: row.role,
  });
}

export function leagueToDTO(row: League) {
  return leagueDTOSchema.parse({
    id: row.id,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: row.deletedAt?.toISOString() ?? null,
    workspaceId: row.workspaceId,
    createdByAdminId: row.createdByAdminId,
    updatedByAdminId: row.updatedByAdminId,
    name: row.name,
    season: row.season,
    sport: row.sport,
    isFollowed: row.isFollowed,
    iconName: row.iconName,
    isArchived: row.isArchived,
    provider: row.provider,
    externalId: row.externalId,
  });
}

export function teamToDTO(row: Team) {
  return teamDTOSchema.parse({
    id: row.id,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: row.deletedAt?.toISOString() ?? null,
    workspaceId: row.workspaceId,
    createdByAdminId: row.createdByAdminId,
    updatedByAdminId: row.updatedByAdminId,
    name: row.name,
    logoUrl: row.logoUrl,
    provider: row.provider,
    externalId: row.externalId,
  });
}

export function matchToDTO(row: Match) {
  return matchDTOSchema.parse({
    id: row.id,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: row.deletedAt?.toISOString() ?? null,
    workspaceId: row.workspaceId,
    createdByAdminId: row.createdByAdminId,
    updatedByAdminId: row.updatedByAdminId,
    leagueId: row.leagueId,
    homeTeamId: row.homeTeamId,
    awayTeamId: row.awayTeamId,
    homeTeam: row.homeTeam,
    awayTeam: row.awayTeam,
    matchDate: row.matchDate.toISOString(),
    provider: row.provider,
    externalId: row.externalId,
    matchStatus: row.matchStatus,
    bettingStatus: row.bettingStatus,
    providerPeriod: row.providerPeriod,
    providerLastUpdatedAt: row.providerLastUpdatedAt?.toISOString() ?? null,
    isExtraTime: row.isExtraTime,
    isPenaltyShootout: row.isPenaltyShootout,
    actualHomeScore: row.actualHomeScore,
    actualAwayScore: row.actualAwayScore,
    providerHomeScoreRaw: row.providerHomeScoreRaw,
    providerAwayScoreRaw: row.providerAwayScoreRaw,
    providerResultConfidence: row.providerResultConfidence,
    resultSource: row.resultSource,
    resultSyncedAt: row.resultSyncedAt?.toISOString() ?? null,
    resultType: row.resultType,
    settledAt: row.settledAt?.toISOString() ?? null,
    notes: row.notes,
  });
}

export function scoreOddToDTO(row: ScoreOdd) {
  return scoreOddDTOSchema.parse({
    id: row.id,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: row.deletedAt?.toISOString() ?? null,
    workspaceId: row.workspaceId,
    createdByAdminId: row.createdByAdminId,
    updatedByAdminId: row.updatedByAdminId,
    matchId: row.matchId,
    homeScore: row.homeScore,
    awayScore: row.awayScore,
    isOtherScore: row.isOtherScore,
    multiplier: row.multiplier.toString(),
    multiplierScale: row.multiplierScale,
    displayOrder: row.displayOrder,
    source: row.source,
    sourceConfidence: row.sourceConfidence,
    isActive: row.isActive,
  });
}

export function playerToDTO(row: Player) {
  return playerDTOSchema.parse({
    id: row.id,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: row.deletedAt?.toISOString() ?? null,
    workspaceId: row.workspaceId,
    createdByAdminId: row.createdByAdminId,
    updatedByAdminId: row.updatedByAdminId,
    name: row.name,
    normalizedName: row.normalizedName,
    note: row.note,
    isArchived: row.isArchived,
  });
}

export function betEntryToDTO(row: BetEntry) {
  return betEntryDTOSchema.parse({
    id: row.id,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: row.deletedAt?.toISOString() ?? null,
    workspaceId: row.workspaceId,
    createdByAdminId: row.createdByAdminId,
    updatedByAdminId: row.updatedByAdminId,
    matchId: row.matchId,
    scoreOddId: row.scoreOddId,
    playerId: row.playerId,
    coins: row.coins.toString(),
    multiplierSnapshot: row.multiplierSnapshot.toString(),
    multiplierScale: row.multiplierScale,
    payoutRoundingMode: row.payoutRoundingMode,
    scoreLabelSnapshot: row.scoreLabelSnapshot,
    status: row.status,
    settledPayout: row.settledPayout?.toString() ?? null,
    note: row.note,
  });
}

export function auditEventToDTO(row: AuditEvent) {
  return auditEventDTOSchema.parse({
    updatedByAdminId: row.updatedByAdminId,
    id: row.id,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: null,
    workspaceId: row.workspaceId,
    actorId: row.actorId,
    action: row.action,
    entityType: row.entityType,
    entityId: row.entityId,
    summary: row.summary,
    before: row.before,
    after: row.after,
  });
}

export function dailyReportExportToDTO(row: DailyReportExport) {
  return dailyReportExportDTOSchema.parse({
    id: row.id,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: row.deletedAt?.toISOString() ?? null,
    workspaceId: row.workspaceId,
    createdByAdminId: row.createdByAdminId,
    updatedByAdminId: row.updatedByAdminId,
    reportDate: row.reportDate.toISOString().slice(0, 10),
    timezone: row.timezone,
    fileFormat: row.fileFormat,
    generatedAt: row.generatedAt?.toISOString() ?? null,
    generatedByAdminId: row.generatedByAdminId,
    snapshotVersion: row.snapshotVersion,
    fileChecksum: row.fileChecksum,
    status: row.status,
    errorCode: row.errorCode,
  });
}

export function syncJobToDTO(row: SyncJob) {
  return syncJobDTOSchema.parse({
    id: row.id,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: row.deletedAt?.toISOString() ?? null,
    workspaceId: row.workspaceId,
    createdByAdminId: row.createdByAdminId,
    updatedByAdminId: row.updatedByAdminId,
    type: row.type,
    provider: row.provider,
    idempotencyKey: row.idempotencyKey,
    status: row.status,
    attempts: row.attempts,
    maxAttempts: row.maxAttempts,
    availableAt: row.availableAt.toISOString(),
    lockedAt: row.lockedAt?.toISOString() ?? null,
    finishedAt: row.finishedAt?.toISOString() ?? null,
    lastErrorCode: row.lastErrorCode,
    payload: row.payload,
  });
}

export function sessionInfoToDTO(row: Session) {
  return sessionInfoDTOSchema.parse({
    updatedByAdminId: row.updatedByAdminId,
    id: row.id,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: null,
    adminId: row.adminId,
    accessExpiresAt: row.accessExpiresAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    revokedAt: row.revokedAt?.toISOString() ?? null,
  });
}
