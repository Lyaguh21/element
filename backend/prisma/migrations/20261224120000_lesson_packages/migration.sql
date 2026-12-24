ALTER TABLE "ScheduledLesson" ADD COLUMN "recipientEndsBefore" TIMESTAMPTZ;

CREATE TABLE "LessonPackage" (
    "id" UUID NOT NULL,
    "cabinetId" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "purchasedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lessonCount" INTEGER NOT NULL CHECK ("lessonCount" BETWEEN 1 AND 1000),
    "priceKopecks" INTEGER NOT NULL CHECK ("priceKopecks" > 0),
    CONSTRAINT "LessonPackage_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "LessonPackage_studentId_cabinetId_fkey" FOREIGN KEY ("studentId", "cabinetId")
      REFERENCES "StudentProfile"("id", "cabinetId") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "LessonPackage_studentId_cabinetId_purchasedAt_idx"
    ON "LessonPackage"("studentId", "cabinetId", "purchasedAt");

UPDATE "ScheduledLesson" AS lesson
SET "recipientEndsBefore" = CURRENT_TIMESTAMP
FROM "StudentProfile" AS student
WHERE lesson."kind" = 'STUDENT' AND lesson."recipientId" = student."id"
  AND lesson."cabinetId" = student."cabinetId" AND student."archived";

UPDATE "ScheduledLessonOverride" AS occurrence
SET "startsAt" = NULL
FROM "StudentProfile" AS student
WHERE occurrence."kind" = 'STUDENT' AND occurrence."recipientId" = student."id"
  AND occurrence."cabinetId" = student."cabinetId" AND student."archived"
  AND occurrence."startsAt" >= CURRENT_TIMESTAMP;
