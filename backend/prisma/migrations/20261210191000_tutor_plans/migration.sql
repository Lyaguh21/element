-- CreateEnum
CREATE TYPE "Plan" AS ENUM ('BASIC', 'PRO');

-- AlterTable
ALTER TABLE "Cabinet" ADD COLUMN     "plan" "Plan" NOT NULL DEFAULT 'BASIC';

-- CreateTable
CREATE TABLE "AiUsage" (
    "id" UUID NOT NULL,
    "cabinetId" UUID NOT NULL,
    "operation" VARCHAR(32) NOT NULL,
    "promptTokens" INTEGER,
    "completionTokens" INTEGER,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AiUsage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AiUsage_cabinetId_createdAt_idx" ON "AiUsage"("cabinetId", "createdAt");

-- AddForeignKey
ALTER TABLE "AiUsage" ADD CONSTRAINT "AiUsage_cabinetId_fkey" FOREIGN KEY ("cabinetId") REFERENCES "Cabinet"("id") ON DELETE CASCADE ON UPDATE CASCADE;
