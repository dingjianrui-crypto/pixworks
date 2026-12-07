ALTER TABLE "pixworks"."users" ADD COLUMN "last_login_at" timestamp with time zone;--> statement-breakpoint
UPDATE "pixworks"."users" AS u
SET "last_login_at" = sessions.last_login_at
FROM (
	SELECT "user_id", max("created_at") AS last_login_at
	FROM "pixworks"."auth_sessions"
	GROUP BY "user_id"
) AS sessions
WHERE u."id" = sessions."user_id";
