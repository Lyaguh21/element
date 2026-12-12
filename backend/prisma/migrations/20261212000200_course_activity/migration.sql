ALTER TABLE "CourseEnrollment" ADD COLUMN "completed" TEXT[] NOT NULL DEFAULT '{}', ADD COLUMN "lastActivity" TIMESTAMPTZ;
