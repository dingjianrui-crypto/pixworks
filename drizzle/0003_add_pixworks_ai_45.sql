SELECT pg_advisory_xact_lock(hashtextextended('pixworks-price-books', 0));--> statement-breakpoint
ALTER TABLE "pixworks"."price_rules" DROP CONSTRAINT "price_rules_product_model_valid";--> statement-breakpoint
ALTER TABLE "pixworks"."price_rules" DROP CONSTRAINT "price_rules_resolution_valid";--> statement-breakpoint
ALTER TABLE "pixworks"."tasks" DROP CONSTRAINT "tasks_product_model_valid";--> statement-breakpoint
ALTER TABLE "pixworks"."tasks" DROP CONSTRAINT "tasks_resolution_valid";--> statement-breakpoint
ALTER TABLE "pixworks"."price_rules" ADD CONSTRAINT "price_rules_product_model_valid" CHECK ("pixworks"."price_rules"."product_model" in ('pixworks_4', 'pixworks_4_pro', 'pixworks_4_5'));--> statement-breakpoint
ALTER TABLE "pixworks"."price_rules" ADD CONSTRAINT "price_rules_resolution_valid" CHECK ("pixworks"."price_rules"."resolution" in ('1k', '1.5k', '2k', '3k', '4k'));--> statement-breakpoint
ALTER TABLE "pixworks"."tasks" ADD CONSTRAINT "tasks_product_model_valid" CHECK ("pixworks"."tasks"."product_model" in ('pixworks_4', 'pixworks_4_pro', 'pixworks_4_5'));--> statement-breakpoint
ALTER TABLE "pixworks"."tasks" ADD CONSTRAINT "tasks_resolution_valid" CHECK ("pixworks"."tasks"."resolution" in ('1k', '1.5k', '2k', '3k', '4k'));--> statement-breakpoint

WITH active_book AS (
	SELECT id, default_profit_rate, default_discount_rate
	FROM pixworks.price_books
	WHERE status = 'active'
), new_book AS (
	INSERT INTO pixworks.price_books (
		version, status, default_profit_rate, default_discount_rate, effective_at
	)
	SELECT 'seedream-5.5-261028', 'draft', default_profit_rate, default_discount_rate, now()
	FROM active_book
	RETURNING id
)
INSERT INTO pixworks.price_rules (
	price_book_id, product_model, operation, resolution,
	provider_output_credits, included_input_count, extra_input_credits,
	profit_rate_override, discount_rate_override
)
SELECT new_book.id, rule.product_model, rule.operation, rule.resolution,
	rule.provider_output_credits, rule.included_input_count, rule.extra_input_credits,
	rule.profit_rate_override, rule.discount_rate_override
FROM active_book
JOIN pixworks.price_rules AS rule ON rule.price_book_id = active_book.id
CROSS JOIN new_book;--> statement-breakpoint

-- Ark charges ¥0.13 for 1K/1.5K outputs, ¥0.23 for 2K, and ¥0.05 per input.
-- Convert at ¥7 per USD and USD 0.001 per credit, rounding each cost up.
INSERT INTO pixworks.price_rules (
	price_book_id, product_model, operation, resolution,
	provider_output_credits, included_input_count, extra_input_credits
)
SELECT book.id, 'pixworks_4_5', operations.operation, sizes.resolution,
	sizes.output_credits, 0, 8
FROM pixworks.price_books AS book
CROSS JOIN (VALUES ('text'), ('single_reference'), ('fusion')) AS operations(operation)
CROSS JOIN (VALUES ('1k', 19), ('1.5k', 19), ('2k', 33)) AS sizes(resolution, output_credits)
WHERE book.status = 'draft';--> statement-breakpoint

UPDATE pixworks.price_books
SET status = 'retired'
WHERE status = 'active';--> statement-breakpoint
UPDATE pixworks.price_books
SET status = 'active'
WHERE version = 'seedream-5.5-261028' AND status = 'draft';
