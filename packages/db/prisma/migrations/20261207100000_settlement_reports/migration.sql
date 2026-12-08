ALTER TABLE "BetEntry" ADD COLUMN "previousSettledPayout" BIGINT;
ALTER TABLE "DailyReportExport" ADD COLUMN "snapshot" JSONB, ADD COLUMN "fileContent" BYTEA, ADD COLUMN "csvContent" BYTEA;
ALTER TABLE "BetEntry" ADD CONSTRAINT "BetEntry_previousPayout_nonnegative" CHECK ("previousSettledPayout" IS NULL OR "previousSettledPayout" >= 0);
