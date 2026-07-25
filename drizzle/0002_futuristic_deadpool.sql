CREATE TABLE "price_books" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version" text NOT NULL,
	"status" text NOT NULL,
	"default_profit_rate" numeric(9, 6) DEFAULT '0.000000' NOT NULL,
	"default_discount_rate" numeric(9, 6) DEFAULT '0.000000' NOT NULL,
	"effective_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "price_books_status_valid" CHECK ("price_books"."status" in ('draft', 'active', 'retired')),
	CONSTRAINT "price_books_profit_rate_nonnegative" CHECK ("price_books"."default_profit_rate" >= 0),
	CONSTRAINT "price_books_discount_rate_valid" CHECK ("price_books"."default_discount_rate" >= 0 and "price_books"."default_discount_rate" <= 1)
);
--> statement-breakpoint
CREATE TABLE "price_rules" (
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
	CONSTRAINT "price_rules_product_model_valid" CHECK ("price_rules"."product_model" in ('pixworks_4', 'pixworks_4_pro')),
	CONSTRAINT "price_rules_operation_valid" CHECK ("price_rules"."operation" in ('text', 'single_reference', 'fusion', 'editor')),
	CONSTRAINT "price_rules_resolution_valid" CHECK ("price_rules"."resolution" in ('1k', '2k', '3k', '4k')),
	CONSTRAINT "price_rules_output_credits_nonnegative" CHECK ("price_rules"."provider_output_credits" >= 0),
	CONSTRAINT "price_rules_included_input_count_nonnegative" CHECK ("price_rules"."included_input_count" >= 0),
	CONSTRAINT "price_rules_extra_input_credits_nonnegative" CHECK ("price_rules"."extra_input_credits" >= 0),
	CONSTRAINT "price_rules_profit_override_nonnegative" CHECK ("price_rules"."profit_rate_override" is null or "price_rules"."profit_rate_override" >= 0),
	CONSTRAINT "price_rules_discount_override_valid" CHECK ("price_rules"."discount_rate_override" is null or ("price_rules"."discount_rate_override" >= 0 and "price_rules"."discount_rate_override" <= 1))
);
--> statement-breakpoint
ALTER TABLE "price_rules" ADD CONSTRAINT "price_rules_price_book_id_price_books_id_fk" FOREIGN KEY ("price_book_id") REFERENCES "public"."price_books"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "price_books_version_unique" ON "price_books" USING btree ("version");--> statement-breakpoint
CREATE UNIQUE INDEX "price_books_single_active_unique" ON "price_books" USING btree ("status") WHERE "price_books"."status" = 'active';--> statement-breakpoint
CREATE UNIQUE INDEX "price_rules_lookup_unique" ON "price_rules" USING btree ("price_book_id","product_model","operation","resolution");--> statement-breakpoint
CREATE INDEX "price_rules_price_book_id_idx" ON "price_rules" USING btree ("price_book_id");--> statement-breakpoint
WITH launch_book AS (
	INSERT INTO "price_books" (
		"version",
		"status",
		"default_profit_rate",
		"default_discount_rate",
		"effective_at"
	)
	VALUES ('2026-07-24.1', 'active', '0.000000', '0.000000', now())
	RETURNING "id"
)
INSERT INTO "price_rules" (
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
