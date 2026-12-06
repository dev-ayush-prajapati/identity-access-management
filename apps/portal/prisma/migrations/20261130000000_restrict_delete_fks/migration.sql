-- Archived users no longer hold a role (archiving now clears roleId), so
-- clear the ones archived before this change; otherwise Restrict would make
-- their old roles undeletable.
UPDATE "User" SET "roleId" = NULL WHERE "archivedAt" IS NOT NULL;

-- DropForeignKey
ALTER TABLE "User" DROP CONSTRAINT "User_roleId_fkey";

-- DropForeignKey
ALTER TABLE "RoleAccess" DROP CONSTRAINT "RoleAccess_applicationId_fkey";

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoleAccess" ADD CONSTRAINT "RoleAccess_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
