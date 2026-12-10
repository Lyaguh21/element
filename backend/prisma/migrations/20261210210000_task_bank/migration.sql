-- CreateTable
CREATE TABLE "BankPack" (
    "id" UUID NOT NULL,
    "cabinetId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BankPack_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BankTask" (
    "cabinetId" UUID NOT NULL,
    "externalId" VARCHAR(120) NOT NULL,
    "packId" UUID NOT NULL,
    "subject" VARCHAR(80) NOT NULL,
    "exam" VARCHAR(3) NOT NULL,
    "kind" VARCHAR(24) NOT NULL,
    "topic" VARCHAR(160) NOT NULL,
    "statement" VARCHAR(12000) NOT NULL,
    "body" JSONB NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "BankTask_pkey" PRIMARY KEY ("cabinetId","externalId")
);

-- CreateTable
CREATE TABLE "BankAsset" (
    "packId" UUID NOT NULL,
    "cabinetId" UUID NOT NULL,
    "path" VARCHAR(260) NOT NULL,
    "mime" VARCHAR(32) NOT NULL,
    "contents" BYTEA NOT NULL,

    CONSTRAINT "BankAsset_pkey" PRIMARY KEY ("packId","path")
);

-- CreateIndex
CREATE UNIQUE INDEX "BankPack_id_cabinetId_key" ON "BankPack"("id", "cabinetId");

-- CreateIndex
CREATE INDEX "BankTask_cabinetId_subject_exam_idx" ON "BankTask"("cabinetId", "subject", "exam");

-- AddForeignKey
ALTER TABLE "BankPack" ADD CONSTRAINT "BankPack_cabinetId_fkey" FOREIGN KEY ("cabinetId") REFERENCES "Cabinet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BankTask" ADD CONSTRAINT "BankTask_packId_cabinetId_fkey" FOREIGN KEY ("packId", "cabinetId") REFERENCES "BankPack"("id", "cabinetId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BankAsset" ADD CONSTRAINT "BankAsset_packId_cabinetId_fkey" FOREIGN KEY ("packId", "cabinetId") REFERENCES "BankPack"("id", "cabinetId") ON DELETE CASCADE ON UPDATE CASCADE;
