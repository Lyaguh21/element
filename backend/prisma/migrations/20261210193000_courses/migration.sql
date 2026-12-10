-- CreateTable
CREATE TABLE "Course" (
    "id" UUID NOT NULL,
    "cabinetId" UUID NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "subject" VARCHAR(80) NOT NULL,
    "direction" VARCHAR(80) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "outline" JSONB NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "Course_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CourseAsset" (
    "courseId" UUID NOT NULL,
    "path" VARCHAR(500) NOT NULL,
    "contents" BYTEA NOT NULL,

    CONSTRAINT "CourseAsset_pkey" PRIMARY KEY ("courseId","path")
);

-- CreateIndex
CREATE INDEX "Course_cabinetId_updatedAt_idx" ON "Course"("cabinetId", "updatedAt");

-- AddForeignKey
ALTER TABLE "Course" ADD CONSTRAINT "Course_cabinetId_fkey" FOREIGN KEY ("cabinetId") REFERENCES "Cabinet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourseAsset" ADD CONSTRAINT "CourseAsset_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;
