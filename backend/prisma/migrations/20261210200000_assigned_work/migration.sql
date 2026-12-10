-- CreateTable
CREATE TABLE "WorkAssignment" (
    "id" UUID NOT NULL,
    "cabinetId" UUID NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "courseTitle" VARCHAR(160) NOT NULL,
    "durationMinutes" INTEGER,
    "dueAt" TIMESTAMPTZ,
    "questions" JSONB NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkDelivery" (
    "id" UUID NOT NULL,
    "cabinetId" UUID NOT NULL,
    "assignmentId" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "startedAt" TIMESTAMPTZ,
    "submittedAt" TIMESTAMPTZ,
    "reviewedAt" TIMESTAMPTZ,
    "answers" JSONB NOT NULL,
    "score" INTEGER,
    "feedback" VARCHAR(4000) NOT NULL DEFAULT '',
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "WorkDelivery_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "WorkAssignment_cabinetId_createdAt_idx" ON "WorkAssignment"("cabinetId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "WorkAssignment_id_cabinetId_key" ON "WorkAssignment"("id", "cabinetId");

-- CreateIndex
CREATE INDEX "WorkDelivery_studentId_cabinetId_idx" ON "WorkDelivery"("studentId", "cabinetId");

-- CreateIndex
CREATE INDEX "WorkDelivery_cabinetId_submittedAt_idx" ON "WorkDelivery"("cabinetId", "submittedAt");

-- CreateIndex
CREATE UNIQUE INDEX "WorkDelivery_assignmentId_studentId_key" ON "WorkDelivery"("assignmentId", "studentId");

-- AddForeignKey
ALTER TABLE "WorkAssignment" ADD CONSTRAINT "WorkAssignment_cabinetId_fkey" FOREIGN KEY ("cabinetId") REFERENCES "Cabinet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkDelivery" ADD CONSTRAINT "WorkDelivery_assignmentId_cabinetId_fkey" FOREIGN KEY ("assignmentId", "cabinetId") REFERENCES "WorkAssignment"("id", "cabinetId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkDelivery" ADD CONSTRAINT "WorkDelivery_studentId_cabinetId_fkey" FOREIGN KEY ("studentId", "cabinetId") REFERENCES "StudentProfile"("id", "cabinetId") ON DELETE RESTRICT ON UPDATE CASCADE;
