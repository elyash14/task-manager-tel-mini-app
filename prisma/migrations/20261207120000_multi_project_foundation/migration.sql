-- Multi-project foundation (Phase 1)
--  * Telegram ids -> BIGINT (user ids exceed 32-bit; chat ids are -100…)
--  * Project + ProjectMember tables
--  * Task / Notification get projectId; existing rows are moved into a
--    "default" project and every existing non-bot user becomes a member.

-- CreateEnum
CREATE TYPE "ProjectRole" AS ENUM ('OWNER', 'ADMIN', 'MEMBER');

-- DropForeignKey (re-created after the column type changes)
ALTER TABLE "Attachment" DROP CONSTRAINT "Attachment_uploadedById_fkey";
ALTER TABLE "Comment" DROP CONSTRAINT "Comment_authorId_fkey";
ALTER TABLE "Notification" DROP CONSTRAINT "Notification_userId_fkey";
ALTER TABLE "NotificationRead" DROP CONSTRAINT "NotificationRead_userId_fkey";
ALTER TABLE "Task" DROP CONSTRAINT "Task_assigneeId_fkey";
ALTER TABLE "Task" DROP CONSTRAINT "Task_createdById_fkey";

-- DropIndex (replaced by project-scoped indexes)
DROP INDEX "Notification_scope_createdAt_idx";
DROP INDEX "Task_assigneeId_idx";
DROP INDEX "Task_status_idx";
DROP INDEX "Task_status_sortOrder_idx";

-- Widen Telegram ids to BIGINT
ALTER TABLE "User" DROP CONSTRAINT "User_pkey",
ALTER COLUMN "id" SET DATA TYPE BIGINT,
ADD CONSTRAINT "User_pkey" PRIMARY KEY ("id");
ALTER TABLE "Attachment" ALTER COLUMN "uploadedById" SET DATA TYPE BIGINT;
ALTER TABLE "Comment" ALTER COLUMN "authorId" SET DATA TYPE BIGINT;
ALTER TABLE "Notification" ALTER COLUMN "userId" SET DATA TYPE BIGINT;
ALTER TABLE "NotificationRead" ALTER COLUMN "userId" SET DATA TYPE BIGINT;
ALTER TABLE "Task" ALTER COLUMN "assigneeId" SET DATA TYPE BIGINT,
ALTER COLUMN "createdById" SET DATA TYPE BIGINT;

-- CreateTable
CREATE TABLE "Project" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "telegramChatId" BIGINT,
    "notifThreadId" INTEGER,
    "attachThreadId" INTEGER,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdById" BIGINT,

    CONSTRAINT "Project_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ProjectMember" (
    "projectId" TEXT NOT NULL,
    "userId" BIGINT NOT NULL,
    "role" "ProjectRole" NOT NULL DEFAULT 'MEMBER',
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProjectMember_pkey" PRIMARY KEY ("projectId","userId")
);

-- Backfill: the default project (id must match DEFAULT_PROJECT_ID, default "default").
-- Its Telegram chat/topic ids stay NULL here; the app falls back to the
-- TELEGRAM_GROUP_ID / *_THREAD_ID env vars for this project until they are set.
INSERT INTO "Project" ("id", "name", "createdAt", "updatedAt", "createdById")
VALUES (
  'default',
  'Team',
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP,
  (SELECT "createdById" FROM "Task" ORDER BY "createdAt" ASC LIMIT 1)
);

INSERT INTO "ProjectMember" ("projectId", "userId", "role")
SELECT 'default', u."id",
       CASE WHEN u."id" = p."createdById" THEN 'OWNER'::"ProjectRole" ELSE 'MEMBER'::"ProjectRole" END
FROM "User" u CROSS JOIN "Project" p
WHERE p."id" = 'default' AND u."isBot" = false;

ALTER TABLE "Task" ADD COLUMN "projectId" TEXT;
UPDATE "Task" SET "projectId" = 'default';
ALTER TABLE "Task" ALTER COLUMN "projectId" SET NOT NULL;

ALTER TABLE "Notification" ADD COLUMN "projectId" TEXT;
UPDATE "Notification" SET "projectId" = 'default';
ALTER TABLE "Notification" ALTER COLUMN "projectId" SET NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "Project_telegramChatId_key" ON "Project"("telegramChatId");
CREATE INDEX "ProjectMember_userId_idx" ON "ProjectMember"("userId");
CREATE INDEX "Notification_projectId_scope_createdAt_idx" ON "Notification"("projectId", "scope", "createdAt");
CREATE INDEX "Task_projectId_status_sortOrder_idx" ON "Task"("projectId", "status", "sortOrder");
CREATE INDEX "Task_projectId_assigneeId_idx" ON "Task"("projectId", "assigneeId");

-- AddForeignKey
ALTER TABLE "Project" ADD CONSTRAINT "Project_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ProjectMember" ADD CONSTRAINT "ProjectMember_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProjectMember" ADD CONSTRAINT "ProjectMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Task" ADD CONSTRAINT "Task_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Task" ADD CONSTRAINT "Task_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Task" ADD CONSTRAINT "Task_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Comment" ADD CONSTRAINT "Comment_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Attachment" ADD CONSTRAINT "Attachment_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "NotificationRead" ADD CONSTRAINT "NotificationRead_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
