ALTER TABLE "Match" ADD COLUMN "isFollowed" BOOLEAN NOT NULL DEFAULT false,
 ADD COLUMN "regulationTimeComplete" BOOLEAN NOT NULL DEFAULT false,
 ADD COLUMN "lastSyncAt" TIMESTAMPTZ(3), ADD COLUMN "syncStatus" TEXT NOT NULL DEFAULT 'never',
 ADD COLUMN "syncErrorCode" TEXT;
CREATE TABLE "MutationReceipt" (
 "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(), "workspaceId" UUID NOT NULL,
 "actorId" UUID NOT NULL, "key" UUID NOT NULL, "fingerprint" TEXT NOT NULL,
 "response" JSONB NOT NULL, "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "MutationReceipt_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE RESTRICT
);
CREATE UNIQUE INDEX "MutationReceipt_workspaceId_key_key" ON "MutationReceipt"("workspaceId", "key");

ALTER TABLE "Workspace" ADD COLUMN "timezone" TEXT NOT NULL DEFAULT 'UTC';
