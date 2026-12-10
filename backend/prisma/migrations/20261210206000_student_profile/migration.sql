-- AlterTable
ALTER TABLE "StudentProfile" ADD COLUMN     "notes" VARCHAR(4000) NOT NULL DEFAULT '';

-- CreateTable
CREATE TABLE "StudentRate" (
    "studentId" UUID NOT NULL,
    "cabinetId" UUID NOT NULL,
    "effectiveAt" TIMESTAMPTZ NOT NULL,
    "priceKopecks" INTEGER,

    CONSTRAINT "StudentRate_pkey" PRIMARY KEY ("studentId","effectiveAt")
);

-- AddForeignKey
ALTER TABLE "StudentRate" ADD CONSTRAINT "StudentRate_studentId_cabinetId_fkey" FOREIGN KEY ("studentId", "cabinetId") REFERENCES "StudentProfile"("id", "cabinetId") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "StudentRate" ("studentId", "cabinetId", "effectiveAt", "priceKopecks")
SELECT "id", "cabinetId", TIMESTAMPTZ '1970-01-01 00:00:00+00', "priceKopecks" FROM "StudentProfile";
