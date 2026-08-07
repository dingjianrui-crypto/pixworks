ALTER TABLE "pixworks"."tasks" ADD COLUMN "task_kind" text DEFAULT 'generation' NOT NULL;--> statement-breakpoint
ALTER TABLE "pixworks"."tasks" ADD COLUMN "decomposition_manifest" jsonb;--> statement-breakpoint
ALTER TABLE "pixworks"."tasks" ADD CONSTRAINT "tasks_kind_valid" CHECK ("pixworks"."tasks"."task_kind" in ('generation', 'editor', 'decomposition'));