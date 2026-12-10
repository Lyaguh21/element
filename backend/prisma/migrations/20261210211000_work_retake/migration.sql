-- CreateEnum
CREATE TYPE "WorkPurpose" AS ENUM ('INITIAL', 'RETAKE', 'CORRECTION');

-- AlterTable
ALTER TABLE "WorkAssignment" ADD COLUMN     "purpose" "WorkPurpose" NOT NULL DEFAULT 'INITIAL';

-- AlterTable
ALTER TABLE "WorkDelivery" ADD COLUMN     "rootId" UUID;

-- CreateIndex
CREATE INDEX "WorkDelivery_rootId_cabinetId_idx" ON "WorkDelivery"("rootId", "cabinetId");

-- AddForeignKey
ALTER TABLE "WorkDelivery" ADD CONSTRAINT "WorkDelivery_rootId_cabinetId_fkey" FOREIGN KEY ("rootId", "cabinetId") REFERENCES "WorkDelivery"("id", "cabinetId") ON DELETE RESTRICT ON UPDATE CASCADE;
