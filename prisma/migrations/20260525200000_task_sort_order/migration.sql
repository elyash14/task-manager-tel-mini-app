-- AlterTable
ALTER TABLE "Task" ADD COLUMN "sortOrder" INTEGER NOT NULL DEFAULT 0;

-- Backfill order per status from createdAt
WITH ranked AS (
  SELECT id, (ROW_NUMBER() OVER (PARTITION BY status ORDER BY "createdAt" ASC) - 1) AS rn
  FROM "Task"
)
UPDATE "Task" t
SET "sortOrder" = r.rn
FROM ranked r
WHERE t.id = r.id;

-- CreateIndex
CREATE INDEX "Task_status_sortOrder_idx" ON "Task"("status", "sortOrder");
