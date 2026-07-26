CREATE SCHEMA IF NOT EXISTS "pixworks";
--> statement-breakpoint
CREATE TYPE "pixworks"."ledger_type" AS ENUM('trial_grant', 'purchase', 'generation_precharge', 'generation_refund', 'manual_adjustment');--> statement-breakpoint
CREATE TYPE "pixworks"."payment_status" AS ENUM('created', 'paid', 'expired', 'failed');--> statement-breakpoint
CREATE TYPE "pixworks"."task_status" AS ENUM('processing', 'succeeded', 'failed');--> statement-breakpoint
CREATE TABLE "pixworks"."auth_accounts" (
	"user_id" uuid NOT NULL,
	"type" text NOT NULL,
	"provider" text NOT NULL,
	"provider_account_id" text NOT NULL,
	"refresh_token" text,
	"access_token" text,
	"expires_at" integer,
	"token_type" text,
	"scope" text,
	"id_token" text,
	"session_state" text,
	CONSTRAINT "auth_accounts_provider_pk" PRIMARY KEY("provider","provider_account_id")
);
--> statement-breakpoint
CREATE TABLE "pixworks"."auth_sessions" (
	"session_token" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pixworks"."credit_accounts" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"balance" bigint DEFAULT 0 NOT NULL,
	"version" bigint DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "credit_accounts_balance_nonnegative" CHECK ("pixworks"."credit_accounts"."balance" >= 0),
	CONSTRAINT "credit_accounts_version_nonnegative" CHECK ("pixworks"."credit_accounts"."version" >= 0)
);
--> statement-breakpoint
CREATE TABLE "pixworks"."credit_ledger" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"type" "pixworks"."ledger_type" NOT NULL,
	"amount" bigint NOT NULL,
	"balance_after" bigint NOT NULL,
	"task_id" uuid,
	"payment_id" uuid,
	"idempotency_key" text NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pixworks"."payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"pack_code" text NOT NULL,
	"amount_usd_cents" integer NOT NULL,
	"credits" bigint NOT NULL,
	"stripe_price_id" text NOT NULL,
	"stripe_checkout_session_id" text,
	"stripe_payment_intent_id" text,
	"status" "pixworks"."payment_status" DEFAULT 'created' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"paid_at" timestamp with time zone,
	CONSTRAINT "payments_pack_code_valid" CHECK ("pixworks"."payments"."pack_code" in ('starter', 'pro')),
	CONSTRAINT "payments_amount_positive" CHECK ("pixworks"."payments"."amount_usd_cents" > 0),
	CONSTRAINT "payments_credits_positive" CHECK ("pixworks"."payments"."credits" > 0)
);
--> statement-breakpoint
CREATE TABLE "pixworks"."price_books" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version" text NOT NULL,
	"status" text NOT NULL,
	"default_profit_rate" numeric(9, 6) DEFAULT '0.000000' NOT NULL,
	"default_discount_rate" numeric(9, 6) DEFAULT '0.000000' NOT NULL,
	"effective_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "price_books_status_valid" CHECK ("pixworks"."price_books"."status" in ('draft', 'active', 'retired')),
	CONSTRAINT "price_books_profit_rate_nonnegative" CHECK ("pixworks"."price_books"."default_profit_rate" >= 0),
	CONSTRAINT "price_books_discount_rate_valid" CHECK ("pixworks"."price_books"."default_discount_rate" >= 0 and "pixworks"."price_books"."default_discount_rate" <= 1)
);
--> statement-breakpoint
CREATE TABLE "pixworks"."price_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"price_book_id" uuid NOT NULL,
	"product_model" text NOT NULL,
	"operation" text NOT NULL,
	"resolution" text NOT NULL,
	"provider_output_credits" bigint NOT NULL,
	"included_input_count" integer NOT NULL,
	"extra_input_credits" bigint NOT NULL,
	"profit_rate_override" numeric(9, 6),
	"discount_rate_override" numeric(9, 6),
	CONSTRAINT "price_rules_product_model_valid" CHECK ("pixworks"."price_rules"."product_model" in ('pixworks_4', 'pixworks_4_pro')),
	CONSTRAINT "price_rules_operation_valid" CHECK ("pixworks"."price_rules"."operation" in ('text', 'single_reference', 'fusion', 'editor')),
	CONSTRAINT "price_rules_resolution_valid" CHECK ("pixworks"."price_rules"."resolution" in ('1k', '2k', '3k', '4k')),
	CONSTRAINT "price_rules_output_credits_nonnegative" CHECK ("pixworks"."price_rules"."provider_output_credits" >= 0),
	CONSTRAINT "price_rules_included_input_count_nonnegative" CHECK ("pixworks"."price_rules"."included_input_count" >= 0),
	CONSTRAINT "price_rules_extra_input_credits_nonnegative" CHECK ("pixworks"."price_rules"."extra_input_credits" >= 0),
	CONSTRAINT "price_rules_profit_override_nonnegative" CHECK ("pixworks"."price_rules"."profit_rate_override" is null or "pixworks"."price_rules"."profit_rate_override" >= 0),
	CONSTRAINT "price_rules_discount_override_valid" CHECK ("pixworks"."price_rules"."discount_rate_override" is null or ("pixworks"."price_rules"."discount_rate_override" >= 0 and "pixworks"."price_rules"."discount_rate_override" <= 1))
);
--> statement-breakpoint
CREATE TABLE "pixworks"."stripe_events" (
	"event_id" text PRIMARY KEY NOT NULL,
	"event_type" text NOT NULL,
	"payload_sha256" text NOT NULL,
	"status" text DEFAULT 'processing' NOT NULL,
	"attempts" integer DEFAULT 1 NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_at" timestamp with time zone,
	"last_error_code" text,
	CONSTRAINT "stripe_events_status_valid" CHECK ("pixworks"."stripe_events"."status" in ('processing', 'processed', 'failed')),
	CONSTRAINT "stripe_events_attempts_positive" CHECK ("pixworks"."stripe_events"."attempts" > 0)
);
--> statement-breakpoint
CREATE TABLE "pixworks"."tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"status" "pixworks"."task_status" DEFAULT 'processing' NOT NULL,
	"product_model" text NOT NULL,
	"vendor_model_id" text NOT NULL,
	"prompt" text NOT NULL,
	"aspect_ratio" text NOT NULL,
	"resolution" text NOT NULL,
	"input_count" integer NOT NULL,
	"input_blob_urls" text[] DEFAULT ARRAY[]::text[] NOT NULL,
	"output_blob_url" text,
	"output_width" integer,
	"output_height" integer,
	"failure_code" text,
	"provider_request_id" text,
	"client_idempotency_key" text NOT NULL,
	"price_book_version" text NOT NULL,
	"provider_baseline_credits" bigint NOT NULL,
	"profit_rate" numeric(9, 6) NOT NULL,
	"discount_rate" numeric(9, 6) NOT NULL,
	"final_charge_credits" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "tasks_product_model_valid" CHECK ("pixworks"."tasks"."product_model" in ('pixworks_4', 'pixworks_4_pro')),
	CONSTRAINT "tasks_resolution_valid" CHECK ("pixworks"."tasks"."resolution" in ('1k', '2k', '3k', '4k')),
	CONSTRAINT "tasks_input_count_nonnegative" CHECK ("pixworks"."tasks"."input_count" >= 0),
	CONSTRAINT "tasks_final_charge_nonnegative" CHECK ("pixworks"."tasks"."final_charge_credits" >= 0)
);
--> statement-breakpoint
CREATE TABLE "pixworks"."users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"display_name" text,
	"email" text NOT NULL,
	"email_verified_at" timestamp with time zone,
	"avatar_url" text,
	"provisioned_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "pixworks"."auth_accounts" ADD CONSTRAINT "auth_accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "pixworks"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pixworks"."auth_sessions" ADD CONSTRAINT "auth_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "pixworks"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pixworks"."credit_accounts" ADD CONSTRAINT "credit_accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "pixworks"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pixworks"."credit_ledger" ADD CONSTRAINT "credit_ledger_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "pixworks"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pixworks"."payments" ADD CONSTRAINT "payments_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "pixworks"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pixworks"."price_rules" ADD CONSTRAINT "price_rules_price_book_id_price_books_id_fk" FOREIGN KEY ("price_book_id") REFERENCES "pixworks"."price_books"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pixworks"."tasks" ADD CONSTRAINT "tasks_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "pixworks"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "auth_accounts_user_id_idx" ON "pixworks"."auth_accounts" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "auth_sessions_user_id_idx" ON "pixworks"."auth_sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "auth_sessions_expires_at_idx" ON "pixworks"."auth_sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "credit_ledger_idempotency_key_unique" ON "pixworks"."credit_ledger" USING btree ("idempotency_key");--> statement-breakpoint
CREATE INDEX "credit_ledger_user_created_idx" ON "pixworks"."credit_ledger" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "credit_ledger_task_id_idx" ON "pixworks"."credit_ledger" USING btree ("task_id");--> statement-breakpoint
CREATE INDEX "credit_ledger_payment_id_idx" ON "pixworks"."credit_ledger" USING btree ("payment_id");--> statement-breakpoint
CREATE UNIQUE INDEX "payments_checkout_session_unique" ON "pixworks"."payments" USING btree ("stripe_checkout_session_id");--> statement-breakpoint
CREATE INDEX "payments_user_created_idx" ON "pixworks"."payments" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "price_books_version_unique" ON "pixworks"."price_books" USING btree ("version");--> statement-breakpoint
CREATE UNIQUE INDEX "price_books_single_active_unique" ON "pixworks"."price_books" USING btree ("status") WHERE "pixworks"."price_books"."status" = 'active';--> statement-breakpoint
CREATE UNIQUE INDEX "price_rules_lookup_unique" ON "pixworks"."price_rules" USING btree ("price_book_id","product_model","operation","resolution");--> statement-breakpoint
CREATE INDEX "price_rules_price_book_id_idx" ON "pixworks"."price_rules" USING btree ("price_book_id");--> statement-breakpoint
CREATE INDEX "stripe_events_status_received_idx" ON "pixworks"."stripe_events" USING btree ("status","received_at");--> statement-breakpoint
CREATE UNIQUE INDEX "tasks_user_idempotency_unique" ON "pixworks"."tasks" USING btree ("user_id","client_idempotency_key");--> statement-breakpoint
CREATE INDEX "tasks_user_created_idx" ON "pixworks"."tasks" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "tasks_status_created_idx" ON "pixworks"."tasks" USING btree ("status","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "users_email_unique" ON "pixworks"."users" USING btree ("email");--> statement-breakpoint
CREATE INDEX "users_provisioned_at_idx" ON "pixworks"."users" USING btree ("provisioned_at");
--> statement-breakpoint
WITH launch_book AS (
	INSERT INTO "pixworks"."price_books" (
		"version",
		"status",
		"default_profit_rate",
		"default_discount_rate",
		"effective_at"
	)
	VALUES ('2026-07-25.1', 'active', '0.000000', '0.000000', now())
	RETURNING "id"
)
INSERT INTO "pixworks"."price_rules" (
	"price_book_id",
	"product_model",
	"operation",
	"resolution",
	"provider_output_credits",
	"included_input_count",
	"extra_input_credits"
)
SELECT
	launch_book."id",
	rule."product_model",
	rule."operation",
	rule."resolution",
	rule."provider_output_credits",
	rule."included_input_count",
	rule."extra_input_credits"
FROM launch_book
CROSS JOIN (
	VALUES
		('pixworks_4', 'text', '2k', 35, 14, 0),
		('pixworks_4', 'text', '3k', 35, 14, 0),
		('pixworks_4', 'text', '4k', 35, 14, 0),
		('pixworks_4', 'single_reference', '2k', 35, 14, 0),
		('pixworks_4', 'single_reference', '3k', 35, 14, 0),
		('pixworks_4', 'single_reference', '4k', 35, 14, 0),
		('pixworks_4', 'fusion', '2k', 35, 14, 0),
		('pixworks_4', 'fusion', '3k', 35, 14, 0),
		('pixworks_4', 'fusion', '4k', 35, 14, 0),
		('pixworks_4_pro', 'text', '1k', 45, 0, 0),
		('pixworks_4_pro', 'text', '2k', 90, 0, 0),
		('pixworks_4_pro', 'single_reference', '1k', 45, 1, 0),
		('pixworks_4_pro', 'single_reference', '2k', 90, 1, 0),
		('pixworks_4_pro', 'fusion', '1k', 45, 1, 3),
		('pixworks_4_pro', 'fusion', '2k', 90, 1, 3),
		('pixworks_4_pro', 'editor', '1k', 45, 1, 0),
		('pixworks_4_pro', 'editor', '2k', 90, 1, 0)
) AS rule(
	"product_model",
	"operation",
	"resolution",
	"provider_output_credits",
	"included_input_count",
	"extra_input_credits"
);
