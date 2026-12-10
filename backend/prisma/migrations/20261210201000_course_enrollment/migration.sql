-- AlterTable
ALTER TABLE "Course" ADD COLUMN     "publishedOutline" JSONB;

-- CreateTable
CREATE TABLE "CourseEnrollment" (
    "cabinetId" UUID NOT NULL,
    "courseId" UUID NOT NULL,
    "studentId" UUID NOT NULL,

    CONSTRAINT "CourseEnrollment_pkey" PRIMARY KEY ("courseId","studentId")
);

-- CreateIndex
CREATE INDEX "CourseEnrollment_studentId_cabinetId_idx" ON "CourseEnrollment"("studentId", "cabinetId");

-- CreateIndex
CREATE UNIQUE INDEX "Course_id_cabinetId_key" ON "Course"("id", "cabinetId");

-- AddForeignKey
ALTER TABLE "CourseEnrollment" ADD CONSTRAINT "CourseEnrollment_courseId_cabinetId_fkey" FOREIGN KEY ("courseId", "cabinetId") REFERENCES "Course"("id", "cabinetId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourseEnrollment" ADD CONSTRAINT "CourseEnrollment_studentId_cabinetId_fkey" FOREIGN KEY ("studentId", "cabinetId") REFERENCES "StudentProfile"("id", "cabinetId") ON DELETE RESTRICT ON UPDATE CASCADE;
