ALTER TABLE "CourseAsset" ALTER COLUMN "contents" DROP NOT NULL, ADD COLUMN "objectKey" TEXT;
ALTER TABLE "CourseAsset" ADD CONSTRAINT "course_asset_source" CHECK ("contents" IS NOT NULL OR "objectKey" IS NOT NULL);
ALTER TABLE "WorkDelivery" ADD COLUMN "homeworkId" UUID;
CREATE UNIQUE INDEX "WorkDelivery_studentId_homeworkId_key" ON "WorkDelivery"("studentId", "homeworkId");
