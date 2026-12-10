ALTER TABLE "Account" ADD COLUMN "utcOffsetMinutes" INTEGER NOT NULL DEFAULT 180;

ALTER TABLE "Account" ADD CONSTRAINT "Account_utc_offset_check"
  CHECK ("utcOffsetMinutes" BETWEEN -720 AND 840 AND "utcOffsetMinutes" % 15 = 0);
