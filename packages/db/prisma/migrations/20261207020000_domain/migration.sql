-- CreateEnum
CREATE TYPE "SportType" AS ENUM ('football');

-- CreateEnum
CREATE TYPE "MatchStatus" AS ENUM ('upcoming', 'live', 'finished', 'postponed', 'cancelled');

-- CreateEnum
CREATE TYPE "ProviderPeriod" AS ENUM ('notStarted', 'firstHalf', 'halftime', 'secondHalf', 'finished');

-- CreateEnum
CREATE TYPE "BettingStatus" AS ENUM ('open', 'locked', 'suspended', 'settled');

-- CreateEnum
CREATE TYPE "ResultSource" AS ENUM ('api', 'manualOverride');

-- CreateEnum
CREATE TYPE "ResultType" AS ENUM ('exactScore', 'otherScore', 'cancelled', 'undecided');

-- CreateEnum
CREATE TYPE "OddSource" AS ENUM ('manual', 'template', 'ocr');

-- CreateEnum
CREATE TYPE "PayoutRoundingMode" AS ENUM ('halfUp', 'down', 'up');

-- CreateEnum
CREATE TYPE "BetStatus" AS ENUM ('pending', 'won', 'lost', 'voided');

-- CreateEnum
CREATE TYPE "ReportFormat" AS ENUM ('xlsx', 'csv');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('queued', 'generating', 'completed', 'failed');

-- CreateEnum
CREATE TYPE "SyncJobType" AS ENUM ('competitions', 'fixtures', 'liveScores', 'finalScores', 'settlement', 'dailyReport', 'tokenCleanup');

-- CreateEnum
CREATE TYPE "SyncJobStatus" AS ENUM ('queued', 'running', 'completed', 'failed', 'deadLetter');

-- AlterTable
ALTER TABLE "AdminAccount" ADD COLUMN     "deletedAt" TIMESTAMP(3),
ADD COLUMN     "lastSeenAt" TIMESTAMP(3),
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "Workspace" ADD COLUMN     "createdByAdminId" UUID,
ADD COLUMN     "deletedAt" TIMESTAMP(3),
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "updatedByAdminId" UUID,
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "Membership" ADD COLUMN     "deletedAt" TIMESTAMP(3),
ADD COLUMN     "id" UUID NOT NULL DEFAULT gen_random_uuid(),
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "updatedByAdminId" UUID;

-- AlterTable
ALTER TABLE "Session" ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "AuditEvent" ADD COLUMN     "entityType" TEXT NOT NULL DEFAULT 'auth',
ADD COLUMN     "summary" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 1;

-- CreateTable
CREATE TABLE "League" (
    "id" UUID NOT NULL,
    "workspaceId" UUID NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdByAdminId" UUID,
    "updatedByAdminId" UUID,
    "deletedAt" TIMESTAMPTZ(3),
    "name" TEXT NOT NULL,
    "season" TEXT,
    "sport" "SportType" NOT NULL DEFAULT 'football',
    "isFollowed" BOOLEAN NOT NULL DEFAULT false,
    "iconName" TEXT,
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "provider" TEXT,
    "externalId" TEXT,

    CONSTRAINT "League_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Team" (
    "id" UUID NOT NULL,
    "workspaceId" UUID NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdByAdminId" UUID,
    "updatedByAdminId" UUID,
    "deletedAt" TIMESTAMPTZ(3),
    "name" TEXT NOT NULL,
    "logoUrl" TEXT,
    "provider" TEXT,
    "externalId" TEXT,

    CONSTRAINT "Team_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Match" (
    "id" UUID NOT NULL,
    "workspaceId" UUID NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdByAdminId" UUID,
    "updatedByAdminId" UUID,
    "deletedAt" TIMESTAMPTZ(3),
    "leagueId" UUID,
    "homeTeamId" UUID,
    "awayTeamId" UUID,
    "homeTeam" TEXT NOT NULL,
    "awayTeam" TEXT NOT NULL,
    "matchDate" TIMESTAMPTZ(3) NOT NULL,
    "provider" TEXT,
    "externalId" TEXT,
    "matchStatus" "MatchStatus" NOT NULL DEFAULT 'upcoming',
    "bettingStatus" "BettingStatus" NOT NULL DEFAULT 'locked',
    "providerPeriod" "ProviderPeriod" NOT NULL DEFAULT 'notStarted',
    "providerLastUpdatedAt" TIMESTAMPTZ(3),
    "isExtraTime" BOOLEAN NOT NULL DEFAULT false,
    "isPenaltyShootout" BOOLEAN NOT NULL DEFAULT false,
    "actualHomeScore" INTEGER,
    "actualAwayScore" INTEGER,
    "providerHomeScoreRaw" INTEGER,
    "providerAwayScoreRaw" INTEGER,
    "providerResultConfidence" DOUBLE PRECISION,
    "resultSource" "ResultSource" NOT NULL DEFAULT 'api',
    "resultSyncedAt" TIMESTAMPTZ(3),
    "resultType" "ResultType" NOT NULL DEFAULT 'undecided',
    "settledAt" TIMESTAMPTZ(3),
    "notes" TEXT,

    CONSTRAINT "Match_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScoreOdd" (
    "id" UUID NOT NULL,
    "workspaceId" UUID NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdByAdminId" UUID,
    "updatedByAdminId" UUID,
    "deletedAt" TIMESTAMPTZ(3),
    "matchId" UUID NOT NULL,
    "homeScore" INTEGER,
    "awayScore" INTEGER,
    "isOtherScore" BOOLEAN NOT NULL DEFAULT false,
    "multiplier" BIGINT NOT NULL,
    "multiplierScale" INTEGER NOT NULL DEFAULT 100,
    "displayOrder" INTEGER NOT NULL DEFAULT 0,
    "source" "OddSource" NOT NULL DEFAULT 'manual',
    "sourceConfidence" DOUBLE PRECISION,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "ScoreOdd_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Player" (
    "id" UUID NOT NULL,
    "workspaceId" UUID NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdByAdminId" UUID,
    "updatedByAdminId" UUID,
    "deletedAt" TIMESTAMPTZ(3),
    "name" TEXT NOT NULL,
    "normalizedName" TEXT NOT NULL,
    "note" TEXT,
    "isArchived" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Player_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BetEntry" (
    "id" UUID NOT NULL,
    "workspaceId" UUID NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdByAdminId" UUID,
    "updatedByAdminId" UUID,
    "deletedAt" TIMESTAMPTZ(3),
    "matchId" UUID NOT NULL,
    "scoreOddId" UUID NOT NULL,
    "playerId" UUID NOT NULL,
    "coins" BIGINT NOT NULL,
    "multiplierSnapshot" BIGINT NOT NULL,
    "multiplierScale" INTEGER NOT NULL DEFAULT 100,
    "payoutRoundingMode" "PayoutRoundingMode" NOT NULL DEFAULT 'halfUp',
    "scoreLabelSnapshot" TEXT NOT NULL,
    "status" "BetStatus" NOT NULL DEFAULT 'pending',
    "settledPayout" BIGINT,
    "note" TEXT,

    CONSTRAINT "BetEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DailyReportExport" (
    "id" UUID NOT NULL,
    "workspaceId" UUID NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdByAdminId" UUID,
    "updatedByAdminId" UUID,
    "deletedAt" TIMESTAMPTZ(3),
    "reportDate" DATE NOT NULL,
    "timezone" TEXT NOT NULL,
    "fileFormat" "ReportFormat" NOT NULL DEFAULT 'xlsx',
    "generatedAt" TIMESTAMPTZ(3),
    "generatedByAdminId" UUID,
    "snapshotVersion" TEXT NOT NULL,
    "fileChecksum" TEXT,
    "status" "ReportStatus" NOT NULL DEFAULT 'queued',
    "errorCode" TEXT,

    CONSTRAINT "DailyReportExport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SyncJob" (
    "id" UUID NOT NULL,
    "workspaceId" UUID NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdByAdminId" UUID,
    "updatedByAdminId" UUID,
    "deletedAt" TIMESTAMPTZ(3),
    "type" "SyncJobType" NOT NULL,
    "provider" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "status" "SyncJobStatus" NOT NULL DEFAULT 'queued',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "maxAttempts" INTEGER NOT NULL DEFAULT 5,
    "availableAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lockedAt" TIMESTAMPTZ(3),
    "finishedAt" TIMESTAMPTZ(3),
    "lastErrorCode" TEXT,
    "payload" JSONB,

    CONSTRAINT "SyncJob_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "League_workspaceId_updatedAt_idx" ON "League"("workspaceId", "updatedAt");

-- CreateIndex
CREATE INDEX "League_workspaceId_externalId_idx" ON "League"("workspaceId", "externalId");

-- CreateIndex
CREATE UNIQUE INDEX "League_workspaceId_id_key" ON "League"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "League_workspaceId_provider_externalId_key" ON "League"("workspaceId", "provider", "externalId");

-- CreateIndex
CREATE INDEX "Team_workspaceId_updatedAt_idx" ON "Team"("workspaceId", "updatedAt");

-- CreateIndex
CREATE INDEX "Team_workspaceId_externalId_idx" ON "Team"("workspaceId", "externalId");

-- CreateIndex
CREATE UNIQUE INDEX "Team_workspaceId_id_key" ON "Team"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Team_workspaceId_provider_externalId_key" ON "Team"("workspaceId", "provider", "externalId");

-- CreateIndex
CREATE INDEX "Match_workspaceId_updatedAt_idx" ON "Match"("workspaceId", "updatedAt");

-- CreateIndex
CREATE INDEX "Match_workspaceId_externalId_idx" ON "Match"("workspaceId", "externalId");

-- CreateIndex
CREATE INDEX "Match_workspaceId_matchDate_idx" ON "Match"("workspaceId", "matchDate");

-- CreateIndex
CREATE INDEX "Match_workspaceId_matchStatus_matchDate_idx" ON "Match"("workspaceId", "matchStatus", "matchDate");

-- CreateIndex
CREATE INDEX "Match_workspaceId_bettingStatus_matchDate_idx" ON "Match"("workspaceId", "bettingStatus", "matchDate");

-- CreateIndex
CREATE INDEX "Match_workspaceId_leagueId_matchDate_idx" ON "Match"("workspaceId", "leagueId", "matchDate");

-- CreateIndex
CREATE UNIQUE INDEX "Match_workspaceId_id_key" ON "Match"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Match_workspaceId_provider_externalId_key" ON "Match"("workspaceId", "provider", "externalId");

-- CreateIndex
CREATE INDEX "ScoreOdd_workspaceId_updatedAt_idx" ON "ScoreOdd"("workspaceId", "updatedAt");

-- CreateIndex
CREATE INDEX "ScoreOdd_workspaceId_matchId_displayOrder_idx" ON "ScoreOdd"("workspaceId", "matchId", "displayOrder");

-- CreateIndex
CREATE UNIQUE INDEX "ScoreOdd_workspaceId_id_key" ON "ScoreOdd"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "ScoreOdd_workspaceId_matchId_id_key" ON "ScoreOdd"("workspaceId", "matchId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "ScoreOdd_workspaceId_matchId_homeScore_awayScore_key" ON "ScoreOdd"("workspaceId", "matchId", "homeScore", "awayScore");

-- CreateIndex
CREATE INDEX "Player_workspaceId_updatedAt_idx" ON "Player"("workspaceId", "updatedAt");

-- CreateIndex
CREATE INDEX "Player_workspaceId_normalizedName_idx" ON "Player"("workspaceId", "normalizedName");

-- CreateIndex
CREATE UNIQUE INDEX "Player_workspaceId_id_key" ON "Player"("workspaceId", "id");

-- CreateIndex
CREATE INDEX "BetEntry_workspaceId_updatedAt_idx" ON "BetEntry"("workspaceId", "updatedAt");

-- CreateIndex
CREATE INDEX "BetEntry_workspaceId_matchId_status_idx" ON "BetEntry"("workspaceId", "matchId", "status");

-- CreateIndex
CREATE INDEX "BetEntry_workspaceId_playerId_createdAt_idx" ON "BetEntry"("workspaceId", "playerId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "BetEntry_workspaceId_id_key" ON "BetEntry"("workspaceId", "id");

-- CreateIndex
CREATE INDEX "DailyReportExport_workspaceId_updatedAt_idx" ON "DailyReportExport"("workspaceId", "updatedAt");

-- CreateIndex
CREATE INDEX "DailyReportExport_workspaceId_reportDate_idx" ON "DailyReportExport"("workspaceId", "reportDate");

-- CreateIndex
CREATE INDEX "DailyReportExport_workspaceId_status_idx" ON "DailyReportExport"("workspaceId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "DailyReportExport_workspaceId_id_key" ON "DailyReportExport"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "DailyReportExport_workspaceId_reportDate_timezone_fileForma_key" ON "DailyReportExport"("workspaceId", "reportDate", "timezone", "fileFormat", "snapshotVersion");

-- CreateIndex
CREATE INDEX "SyncJob_workspaceId_updatedAt_idx" ON "SyncJob"("workspaceId", "updatedAt");

-- CreateIndex
CREATE INDEX "SyncJob_workspaceId_status_availableAt_idx" ON "SyncJob"("workspaceId", "status", "availableAt");

-- CreateIndex
CREATE UNIQUE INDEX "SyncJob_workspaceId_id_key" ON "SyncJob"("workspaceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "SyncJob_workspaceId_idempotencyKey_key" ON "SyncJob"("workspaceId", "idempotencyKey");

-- CreateIndex
CREATE UNIQUE INDEX "Membership_id_key" ON "Membership"("id");

-- AddForeignKey
ALTER TABLE "League" ADD CONSTRAINT "League_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "League" ADD CONSTRAINT "League_workspaceId_createdByAdminId_fkey" FOREIGN KEY ("workspaceId", "createdByAdminId") REFERENCES "Membership"("workspaceId", "adminId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "League" ADD CONSTRAINT "League_workspaceId_updatedByAdminId_fkey" FOREIGN KEY ("workspaceId", "updatedByAdminId") REFERENCES "Membership"("workspaceId", "adminId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Team" ADD CONSTRAINT "Team_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Team" ADD CONSTRAINT "Team_workspaceId_createdByAdminId_fkey" FOREIGN KEY ("workspaceId", "createdByAdminId") REFERENCES "Membership"("workspaceId", "adminId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Team" ADD CONSTRAINT "Team_workspaceId_updatedByAdminId_fkey" FOREIGN KEY ("workspaceId", "updatedByAdminId") REFERENCES "Membership"("workspaceId", "adminId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Match" ADD CONSTRAINT "Match_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Match" ADD CONSTRAINT "Match_workspaceId_createdByAdminId_fkey" FOREIGN KEY ("workspaceId", "createdByAdminId") REFERENCES "Membership"("workspaceId", "adminId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Match" ADD CONSTRAINT "Match_workspaceId_updatedByAdminId_fkey" FOREIGN KEY ("workspaceId", "updatedByAdminId") REFERENCES "Membership"("workspaceId", "adminId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Match" ADD CONSTRAINT "Match_workspaceId_leagueId_fkey" FOREIGN KEY ("workspaceId", "leagueId") REFERENCES "League"("workspaceId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Match" ADD CONSTRAINT "Match_workspaceId_homeTeamId_fkey" FOREIGN KEY ("workspaceId", "homeTeamId") REFERENCES "Team"("workspaceId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Match" ADD CONSTRAINT "Match_workspaceId_awayTeamId_fkey" FOREIGN KEY ("workspaceId", "awayTeamId") REFERENCES "Team"("workspaceId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ScoreOdd" ADD CONSTRAINT "ScoreOdd_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ScoreOdd" ADD CONSTRAINT "ScoreOdd_workspaceId_createdByAdminId_fkey" FOREIGN KEY ("workspaceId", "createdByAdminId") REFERENCES "Membership"("workspaceId", "adminId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ScoreOdd" ADD CONSTRAINT "ScoreOdd_workspaceId_updatedByAdminId_fkey" FOREIGN KEY ("workspaceId", "updatedByAdminId") REFERENCES "Membership"("workspaceId", "adminId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ScoreOdd" ADD CONSTRAINT "ScoreOdd_workspaceId_matchId_fkey" FOREIGN KEY ("workspaceId", "matchId") REFERENCES "Match"("workspaceId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Player" ADD CONSTRAINT "Player_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Player" ADD CONSTRAINT "Player_workspaceId_createdByAdminId_fkey" FOREIGN KEY ("workspaceId", "createdByAdminId") REFERENCES "Membership"("workspaceId", "adminId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Player" ADD CONSTRAINT "Player_workspaceId_updatedByAdminId_fkey" FOREIGN KEY ("workspaceId", "updatedByAdminId") REFERENCES "Membership"("workspaceId", "adminId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "BetEntry" ADD CONSTRAINT "BetEntry_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "BetEntry" ADD CONSTRAINT "BetEntry_workspaceId_createdByAdminId_fkey" FOREIGN KEY ("workspaceId", "createdByAdminId") REFERENCES "Membership"("workspaceId", "adminId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "BetEntry" ADD CONSTRAINT "BetEntry_workspaceId_updatedByAdminId_fkey" FOREIGN KEY ("workspaceId", "updatedByAdminId") REFERENCES "Membership"("workspaceId", "adminId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "BetEntry" ADD CONSTRAINT "BetEntry_workspaceId_matchId_fkey" FOREIGN KEY ("workspaceId", "matchId") REFERENCES "Match"("workspaceId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "BetEntry" ADD CONSTRAINT "BetEntry_workspaceId_matchId_scoreOddId_fkey" FOREIGN KEY ("workspaceId", "matchId", "scoreOddId") REFERENCES "ScoreOdd"("workspaceId", "matchId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "BetEntry" ADD CONSTRAINT "BetEntry_workspaceId_playerId_fkey" FOREIGN KEY ("workspaceId", "playerId") REFERENCES "Player"("workspaceId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "DailyReportExport" ADD CONSTRAINT "DailyReportExport_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "DailyReportExport" ADD CONSTRAINT "DailyReportExport_workspaceId_createdByAdminId_fkey" FOREIGN KEY ("workspaceId", "createdByAdminId") REFERENCES "Membership"("workspaceId", "adminId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "DailyReportExport" ADD CONSTRAINT "DailyReportExport_workspaceId_updatedByAdminId_fkey" FOREIGN KEY ("workspaceId", "updatedByAdminId") REFERENCES "Membership"("workspaceId", "adminId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "DailyReportExport" ADD CONSTRAINT "DailyReportExport_workspaceId_generatedByAdminId_fkey" FOREIGN KEY ("workspaceId", "generatedByAdminId") REFERENCES "Membership"("workspaceId", "adminId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "SyncJob" ADD CONSTRAINT "SyncJob_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "SyncJob" ADD CONSTRAINT "SyncJob_workspaceId_createdByAdminId_fkey" FOREIGN KEY ("workspaceId", "createdByAdminId") REFERENCES "Membership"("workspaceId", "adminId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "SyncJob" ADD CONSTRAINT "SyncJob_workspaceId_updatedByAdminId_fkey" FOREIGN KEY ("workspaceId", "updatedByAdminId") REFERENCES "Membership"("workspaceId", "adminId") ON DELETE RESTRICT ON UPDATE RESTRICT;


-- Domain invariants not expressible in Prisma schema syntax. Keep these in migrations.
ALTER TABLE "League" ADD CONSTRAINT "League_version_positive" CHECK ("version" > 0);
ALTER TABLE "Team" ADD CONSTRAINT "Team_version_positive" CHECK ("version" > 0);
ALTER TABLE "Match" ADD CONSTRAINT "Match_version_positive" CHECK ("version" > 0);
ALTER TABLE "ScoreOdd" ADD CONSTRAINT "ScoreOdd_version_positive" CHECK ("version" > 0);
ALTER TABLE "Player" ADD CONSTRAINT "Player_version_positive" CHECK ("version" > 0);
ALTER TABLE "BetEntry" ADD CONSTRAINT "BetEntry_version_positive" CHECK ("version" > 0);
ALTER TABLE "DailyReportExport" ADD CONSTRAINT "DailyReportExport_version_positive" CHECK ("version" > 0);
ALTER TABLE "SyncJob" ADD CONSTRAINT "SyncJob_version_positive" CHECK ("version" > 0);
ALTER TABLE "Workspace" ADD CONSTRAINT "Workspace_version_positive" CHECK ("version" > 0);
ALTER TABLE "AdminAccount" ADD CONSTRAINT "AdminAccount_version_positive" CHECK ("version" > 0);
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_version_positive" CHECK ("version" > 0);
ALTER TABLE "Session" ADD CONSTRAINT "Session_version_positive" CHECK ("version" > 0);
ALTER TABLE "AuditEvent" ADD CONSTRAINT "AuditEvent_version_positive" CHECK ("version" > 0);
ALTER TABLE "League" ADD CONSTRAINT "League_provider_identity_pair" CHECK (("provider" IS NULL AND "externalId" IS NULL) OR ("provider" IS NOT NULL AND "externalId" IS NOT NULL AND length(btrim("provider")) > 0 AND length(btrim("externalId")) > 0));
ALTER TABLE "Team" ADD CONSTRAINT "Team_provider_identity_pair" CHECK (("provider" IS NULL AND "externalId" IS NULL) OR ("provider" IS NOT NULL AND "externalId" IS NOT NULL AND length(btrim("provider")) > 0 AND length(btrim("externalId")) > 0));
ALTER TABLE "Match" ADD CONSTRAINT "Match_provider_identity_pair" CHECK (("provider" IS NULL AND "externalId" IS NULL) OR ("provider" IS NOT NULL AND "externalId" IS NOT NULL AND length(btrim("provider")) > 0 AND length(btrim("externalId")) > 0));
ALTER TABLE "Match" ADD CONSTRAINT "Match_distinct_teams" CHECK ("homeTeamId" IS NULL OR "awayTeamId" IS NULL OR "homeTeamId" <> "awayTeamId");
ALTER TABLE "Match" ADD CONSTRAINT "Match_regulation_score_pair" CHECK (("actualHomeScore" IS NULL AND "actualAwayScore" IS NULL) OR ("actualHomeScore" IS NOT NULL AND "actualAwayScore" IS NOT NULL AND "actualHomeScore" >= 0 AND "actualAwayScore" >= 0));
ALTER TABLE "Match" ADD CONSTRAINT "Match_raw_scores_nonnegative" CHECK (("providerHomeScoreRaw" IS NULL OR "providerHomeScoreRaw" >= 0) AND ("providerAwayScoreRaw" IS NULL OR "providerAwayScoreRaw" >= 0));
ALTER TABLE "Match" ADD CONSTRAINT "Match_confidence_range" CHECK ("providerResultConfidence" IS NULL OR "providerResultConfidence" BETWEEN 0 AND 1);
ALTER TABLE "ScoreOdd" ADD CONSTRAINT "ScoreOdd_score_shape" CHECK (("isOtherScore" AND "homeScore" IS NULL AND "awayScore" IS NULL) OR (NOT "isOtherScore" AND "homeScore" IS NOT NULL AND "awayScore" IS NOT NULL AND "homeScore" >= 0 AND "awayScore" >= 0));
ALTER TABLE "ScoreOdd" ADD CONSTRAINT "ScoreOdd_multiplier_valid" CHECK ("multiplier" > 0 AND "multiplierScale" = 100 AND "displayOrder" >= 0);
ALTER TABLE "ScoreOdd" ADD CONSTRAINT "ScoreOdd_confidence_range" CHECK ("sourceConfidence" IS NULL OR "sourceConfidence" BETWEEN 0 AND 1);
CREATE UNIQUE INDEX "ScoreOdd_one_other_per_match" ON "ScoreOdd" ("workspaceId", "matchId") WHERE "isOtherScore";
ALTER TABLE "BetEntry" ADD CONSTRAINT "BetEntry_money_valid" CHECK ("coins" > 0 AND "multiplierSnapshot" > 0 AND "multiplierScale" = 100 AND ("settledPayout" IS NULL OR "settledPayout" >= 0));
ALTER TABLE "BetEntry" ADD CONSTRAINT "BetEntry_label_nonempty" CHECK (length(btrim("scoreLabelSnapshot")) > 0);
ALTER TABLE "Player" ADD CONSTRAINT "Player_name_nonempty" CHECK (length(btrim("name")) > 0 AND length(btrim("normalizedName")) > 0);
ALTER TABLE "SyncJob" ADD CONSTRAINT "SyncJob_attempts_valid" CHECK ("attempts" >= 0 AND "maxAttempts" > 0 AND length(btrim("idempotencyKey")) > 0);

-- Auth/global records keep nullable actor metadata for legacy/system writes.
ALTER TABLE "AdminAccount" ADD COLUMN "updatedByAdminId" UUID;
ALTER TABLE "Session" ADD COLUMN "updatedByAdminId" UUID;
ALTER TABLE "AuditEvent" ADD COLUMN "updatedByAdminId" UUID;
