-- CreateTable
CREATE TABLE "GroupMessage" (
    "id" BIGSERIAL NOT NULL,
    "clientKey" UUID NOT NULL,
    "cabinetId" UUID NOT NULL,
    "groupId" UUID NOT NULL,
    "authorId" UUID NOT NULL,
    "content" VARCHAR(2000) NOT NULL,
    "sentAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GroupMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GroupChatRead" (
    "cabinetId" UUID NOT NULL,
    "groupId" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "seen" BIGINT NOT NULL,

    CONSTRAINT "GroupChatRead_pkey" PRIMARY KEY ("groupId","accountId")
);

-- CreateIndex
CREATE INDEX "GroupMessage_groupId_id_idx" ON "GroupMessage"("groupId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "GroupMessage_groupId_authorId_clientKey_key" ON "GroupMessage"("groupId", "authorId", "clientKey");

-- AddForeignKey
ALTER TABLE "GroupMessage" ADD CONSTRAINT "GroupMessage_groupId_cabinetId_fkey" FOREIGN KEY ("groupId", "cabinetId") REFERENCES "StudyGroup"("id", "cabinetId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupMessage" ADD CONSTRAINT "GroupMessage_authorId_cabinetId_fkey" FOREIGN KEY ("authorId", "cabinetId") REFERENCES "Account"("id", "cabinetId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupChatRead" ADD CONSTRAINT "GroupChatRead_groupId_cabinetId_fkey" FOREIGN KEY ("groupId", "cabinetId") REFERENCES "StudyGroup"("id", "cabinetId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupChatRead" ADD CONSTRAINT "GroupChatRead_accountId_cabinetId_fkey" FOREIGN KEY ("accountId", "cabinetId") REFERENCES "Account"("id", "cabinetId") ON DELETE CASCADE ON UPDATE CASCADE;
