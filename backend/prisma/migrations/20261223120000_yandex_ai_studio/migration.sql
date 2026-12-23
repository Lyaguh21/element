ALTER TABLE "Cabinet" ADD COLUMN "aiStudioSecret" TEXT;

CREATE TABLE "AiStudioBudget" (
  "fingerprint" TEXT NOT NULL PRIMARY KEY,
  "committedMicros" INTEGER NOT NULL
);
