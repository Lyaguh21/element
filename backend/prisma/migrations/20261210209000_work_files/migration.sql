-- CreateTable
CREATE TABLE "WorkAttachment" (
    "id" UUID NOT NULL,
    "deliveryId" UUID NOT NULL,
    "cabinetId" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "name" VARCHAR(180) NOT NULL,
    "mime" VARCHAR(32) NOT NULL,
    "contents" BYTEA NOT NULL,
    "size" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkAttachment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "WorkAttachment_deliveryId_position_createdAt_idx" ON "WorkAttachment"("deliveryId", "position", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "WorkDelivery_id_cabinetId_key" ON "WorkDelivery"("id", "cabinetId");

-- AddForeignKey
ALTER TABLE "WorkAttachment" ADD CONSTRAINT "WorkAttachment_deliveryId_cabinetId_fkey" FOREIGN KEY ("deliveryId", "cabinetId") REFERENCES "WorkDelivery"("id", "cabinetId") ON DELETE CASCADE ON UPDATE CASCADE;
