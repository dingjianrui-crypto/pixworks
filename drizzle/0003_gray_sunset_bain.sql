CREATE TYPE "public"."task_status" AS ENUM('processing', 'succeeded', 'failed');--> statement-breakpoint
CREATE TABLE "tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"status" "task_status" DEFAULT 'processing' NOT NULL,
	"product_model" text NOT NULL,
	"vendor_model_id" text NOT NULL,
	"prompt" text NOT NULL,
	"aspect_ratio" text NOT NULL,
	"resolution" text NOT NULL,
	"input_count" integer NOT NULL,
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
	CONSTRAINT "tasks_product_model_valid" CHECK ("tasks"."product_model" in ('pixworks_4', 'pixworks_4_pro')),
	CONSTRAINT "tasks_resolution_valid" CHECK ("tasks"."resolution" in ('1k', '2k', '3k', '4k')),
	CONSTRAINT "tasks_input_count_nonnegative" CHECK ("tasks"."input_count" >= 0),
	CONSTRAINT "tasks_final_charge_nonnegative" CHECK ("tasks"."final_charge_credits" >= 0)
);
--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "tasks_user_idempotency_unique" ON "tasks" USING btree ("user_id","client_idempotency_key");--> statement-breakpoint
CREATE INDEX "tasks_user_created_idx" ON "tasks" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "tasks_status_created_idx" ON "tasks" USING btree ("status","created_at");