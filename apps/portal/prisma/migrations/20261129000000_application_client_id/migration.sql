-- AlterTable
ALTER TABLE "Application" ADD COLUMN "clientId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Application_clientId_key" ON "Application"("clientId");

-- Backfill: the dev Finance App, previously identified by its self-reported URL.
UPDATE "Application" SET "clientId" = 'finance-app'
WHERE "id" = (SELECT "id" FROM "Application" WHERE "url" = 'http://localhost:3001' ORDER BY "createdAt" LIMIT 1);
