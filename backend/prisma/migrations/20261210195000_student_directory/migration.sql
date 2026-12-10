-- CreateEnum
CREATE TYPE "TuitionFormat" AS ENUM ('INDIVIDUAL', 'GROUP');

-- CreateTable
CREATE TABLE "StudentProfile" (
    "id" UUID NOT NULL,
    "cabinetId" UUID NOT NULL,
    "parentAccountId" UUID,
    "phone" VARCHAR(40) NOT NULL DEFAULT '',
    "telegram" VARCHAR(180) NOT NULL DEFAULT '',
    "parentPhone" VARCHAR(40) NOT NULL DEFAULT '',
    "parentTelegram" VARCHAR(180) NOT NULL DEFAULT '',
    "subject" VARCHAR(80) NOT NULL,
    "grade" INTEGER NOT NULL,
    "course" VARCHAR(80) NOT NULL,
    "priceKopecks" INTEGER,
    "duration" INTEGER NOT NULL,
    "format" "TuitionFormat" NOT NULL,
    "archived" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "StudentProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudyGroup" (
    "id" UUID NOT NULL,
    "cabinetId" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "subject" VARCHAR(80) NOT NULL,
    "course" VARCHAR(80) NOT NULL,

    CONSTRAINT "StudyGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudyGroupMember" (
    "cabinetId" UUID NOT NULL,
    "groupId" UUID NOT NULL,
    "studentId" UUID NOT NULL,

    CONSTRAINT "StudyGroupMember_pkey" PRIMARY KEY ("groupId","studentId")
);

-- CreateIndex
CREATE UNIQUE INDEX "StudentProfile_parentAccountId_key" ON "StudentProfile"("parentAccountId");

-- CreateIndex
CREATE INDEX "StudentProfile_cabinetId_archived_idx" ON "StudentProfile"("cabinetId", "archived");

-- CreateIndex
CREATE UNIQUE INDEX "StudentProfile_id_cabinetId_key" ON "StudentProfile"("id", "cabinetId");

-- CreateIndex
CREATE UNIQUE INDEX "StudentProfile_parentAccountId_cabinetId_key" ON "StudentProfile"("parentAccountId", "cabinetId");

-- CreateIndex
CREATE INDEX "StudyGroup_cabinetId_name_idx" ON "StudyGroup"("cabinetId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "StudyGroup_id_cabinetId_key" ON "StudyGroup"("id", "cabinetId");

-- CreateIndex
CREATE INDEX "StudyGroupMember_studentId_cabinetId_idx" ON "StudyGroupMember"("studentId", "cabinetId");

-- CreateIndex
CREATE UNIQUE INDEX "Account_id_cabinetId_key" ON "Account"("id", "cabinetId");

-- AddForeignKey
ALTER TABLE "StudentProfile" ADD CONSTRAINT "StudentProfile_cabinetId_fkey" FOREIGN KEY ("cabinetId") REFERENCES "Cabinet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentProfile" ADD CONSTRAINT "StudentProfile_id_cabinetId_fkey" FOREIGN KEY ("id", "cabinetId") REFERENCES "Account"("id", "cabinetId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentProfile" ADD CONSTRAINT "StudentProfile_parentAccountId_cabinetId_fkey" FOREIGN KEY ("parentAccountId", "cabinetId") REFERENCES "Account"("id", "cabinetId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudyGroup" ADD CONSTRAINT "StudyGroup_cabinetId_fkey" FOREIGN KEY ("cabinetId") REFERENCES "Cabinet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudyGroupMember" ADD CONSTRAINT "StudyGroupMember_groupId_cabinetId_fkey" FOREIGN KEY ("groupId", "cabinetId") REFERENCES "StudyGroup"("id", "cabinetId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudyGroupMember" ADD CONSTRAINT "StudyGroupMember_studentId_cabinetId_fkey" FOREIGN KEY ("studentId", "cabinetId") REFERENCES "StudentProfile"("id", "cabinetId") ON DELETE CASCADE ON UPDATE CASCADE;
