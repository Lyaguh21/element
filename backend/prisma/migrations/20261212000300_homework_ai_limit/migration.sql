ALTER TABLE "Cabinet" ADD COLUMN "aiLimit" integer CHECK ("aiLimit" >= 0);
ALTER TABLE "CourseTest" ADD COLUMN "isHomework" boolean NOT NULL DEFAULT false;
UPDATE "CourseTest" t SET "isHomework" = true
FROM "Course" c WHERE c.id = t."courseId"
AND jsonb_path_exists(c.outline, '$.sections.**.homeworkId ? (@ == $id)', jsonb_build_object('id', t.id::text));
