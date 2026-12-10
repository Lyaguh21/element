-- CreateEnum
CREATE TYPE "ScheduledLessonKind" AS ENUM ('STUDENT', 'GROUP', 'TRIAL');

-- CreateTable
CREATE TABLE "ScheduledLesson" (
    "id" UUID NOT NULL,
    "cabinetId" UUID NOT NULL,
    "kind" "ScheduledLessonKind" NOT NULL,
    "recipientId" UUID,
    "title" VARCHAR(160) NOT NULL,
    "startsAt" TIMESTAMPTZ NOT NULL,
    "endsBefore" TIMESTAMPTZ,
    "duration" INTEGER NOT NULL,
    "weekly" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "ScheduledLesson_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScheduledLessonOverride" (
    "lessonId" UUID NOT NULL,
    "cabinetId" UUID NOT NULL,
    "originalAt" TIMESTAMPTZ NOT NULL,
    "startsAt" TIMESTAMPTZ,
    "kind" "ScheduledLessonKind",
    "recipientId" UUID,
    "title" VARCHAR(160),
    "duration" INTEGER,

    CONSTRAINT "ScheduledLessonOverride_pkey" PRIMARY KEY ("lessonId","originalAt")
);

-- CreateTable
CREATE TABLE "GroupRosterPeriod" (
    "id" UUID NOT NULL,
    "cabinetId" UUID NOT NULL,
    "groupId" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "joinedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "leftAt" TIMESTAMPTZ,

    CONSTRAINT "GroupRosterPeriod_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ScheduledLesson_cabinetId_startsAt_idx" ON "ScheduledLesson"("cabinetId", "startsAt");

-- CreateIndex
CREATE UNIQUE INDEX "ScheduledLesson_id_cabinetId_key" ON "ScheduledLesson"("id", "cabinetId");

-- CreateIndex
CREATE INDEX "ScheduledLessonOverride_cabinetId_startsAt_idx" ON "ScheduledLessonOverride"("cabinetId", "startsAt");

-- CreateIndex
CREATE INDEX "GroupRosterPeriod_groupId_joinedAt_idx" ON "GroupRosterPeriod"("groupId", "joinedAt");

-- CreateIndex
CREATE INDEX "GroupRosterPeriod_studentId_cabinetId_idx" ON "GroupRosterPeriod"("studentId", "cabinetId");

-- AddForeignKey
ALTER TABLE "ScheduledLesson" ADD CONSTRAINT "ScheduledLesson_cabinetId_fkey" FOREIGN KEY ("cabinetId") REFERENCES "Cabinet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScheduledLessonOverride" ADD CONSTRAINT "ScheduledLessonOverride_lessonId_cabinetId_fkey" FOREIGN KEY ("lessonId", "cabinetId") REFERENCES "ScheduledLesson"("id", "cabinetId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupRosterPeriod" ADD CONSTRAINT "GroupRosterPeriod_groupId_cabinetId_fkey" FOREIGN KEY ("groupId", "cabinetId") REFERENCES "StudyGroup"("id", "cabinetId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupRosterPeriod" ADD CONSTRAINT "GroupRosterPeriod_studentId_cabinetId_fkey" FOREIGN KEY ("studentId", "cabinetId") REFERENCES "StudentProfile"("id", "cabinetId") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE UNIQUE INDEX "GroupRosterPeriod_open_period" ON "GroupRosterPeriod" ("groupId", "studentId") WHERE "leftAt" IS NULL;
INSERT INTO "GroupRosterPeriod" ("id", "cabinetId", "groupId", "studentId")
SELECT gen_random_uuid(), member."cabinetId", member."groupId", member."studentId"
FROM "StudyGroupMember" member
JOIN "StudentProfile" student ON student."id" = member."studentId" AND student."cabinetId" = member."cabinetId"
WHERE student."archived" = FALSE;

ALTER TABLE "ScheduledLesson" ADD CONSTRAINT "ScheduledLesson_duration_check" CHECK ("duration" BETWEEN 15 AND 360);
ALTER TABLE "ScheduledLessonOverride" ADD CONSTRAINT "ScheduledLessonOverride_duration_check" CHECK ("duration" BETWEEN 15 AND 360);
