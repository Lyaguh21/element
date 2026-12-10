-- CreateEnum
CREATE TYPE "Attendance" AS ENUM ('PRESENT', 'ABSENT', 'EXCUSED');

-- AlterTable
ALTER TABLE "Cabinet" ADD COLUMN     "transferDetails" VARCHAR(800) NOT NULL DEFAULT '';

-- CreateTable
CREATE TABLE "LessonLedger" (
    "lessonId" UUID NOT NULL,
    "cabinetId" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "originalAt" TIMESTAMPTZ NOT NULL,
    "attendance" "Attendance",
    "chargeKopecks" INTEGER NOT NULL,
    "paidKopecks" INTEGER,
    "paidAt" TIMESTAMPTZ,
    "payer" VARCHAR(120) NOT NULL DEFAULT '',
    "reportedAt" TIMESTAMPTZ,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "LessonLedger_pkey" PRIMARY KEY ("lessonId","originalAt","studentId"),
    CONSTRAINT "LessonLedger_charge_nonnegative" CHECK ("chargeKopecks" >= 0),
    CONSTRAINT "LessonLedger_payment_valid" CHECK (("paidKopecks" IS NULL AND "paidAt" IS NULL) OR ("paidKopecks" IS NOT NULL AND "paidAt" IS NOT NULL AND "paidKopecks" > 0 AND "paidKopecks" <= "chargeKopecks"))
);

-- CreateIndex
CREATE INDEX "LessonLedger_cabinetId_studentId_originalAt_idx" ON "LessonLedger"("cabinetId", "studentId", "originalAt");

-- AddForeignKey
ALTER TABLE "LessonLedger" ADD CONSTRAINT "LessonLedger_lessonId_cabinetId_fkey" FOREIGN KEY ("lessonId", "cabinetId") REFERENCES "ScheduledLesson"("id", "cabinetId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonLedger" ADD CONSTRAINT "LessonLedger_studentId_cabinetId_fkey" FOREIGN KEY ("studentId", "cabinetId") REFERENCES "StudentProfile"("id", "cabinetId") ON DELETE RESTRICT ON UPDATE CASCADE;
