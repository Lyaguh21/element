ALTER TABLE "Account" DROP CONSTRAINT "Account_login_format_check";
ALTER TABLE "Account" ADD CONSTRAINT "Account_login_format_check" CHECK ("login" ~ '^[a-z0-9][a-z0-9._@-]{2,63}$');
