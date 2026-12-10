-- CreateTable
CREATE TABLE "TelegramLink" (
    "accountId" UUID NOT NULL,
    "tokenHash" CHAR(64),
    "expiresAt" TIMESTAMPTZ,
    "candidateChat" VARCHAR(22),
    "candidateLabel" VARCHAR(120),
    "chatId" VARCHAR(22),

    CONSTRAINT "TelegramLink_pkey" PRIMARY KEY ("accountId")
);

-- CreateTable
CREATE TABLE "TelegramNotice" (
    "id" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "eventKey" VARCHAR(200) NOT NULL,
    "kind" VARCHAR(24) NOT NULL,
    "path" VARCHAR(300) NOT NULL,
    "availableAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentAt" TIMESTAMPTZ,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "attempts" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "TelegramNotice_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TelegramLink_tokenHash_key" ON "TelegramLink"("tokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "TelegramLink_chatId_key" ON "TelegramLink"("chatId");

-- CreateIndex
CREATE INDEX "TelegramNotice_availableAt_sentAt_idx" ON "TelegramNotice"("availableAt", "sentAt");

-- CreateIndex
CREATE INDEX "TelegramNotice_createdAt_idx" ON "TelegramNotice"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "TelegramNotice_accountId_eventKey_key" ON "TelegramNotice"("accountId", "eventKey");

-- AddForeignKey
ALTER TABLE "TelegramLink" ADD CONSTRAINT "TelegramLink_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TelegramNotice" ADD CONSTRAINT "TelegramNotice_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;
