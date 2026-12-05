ALTER TABLE "workspace_users" ADD COLUMN "access_removed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "workspace_users" ADD COLUMN "access_removed_by" integer;--> statement-breakpoint
ALTER TABLE "workspace_users" ADD COLUMN "access_remove_request_id" text;--> statement-breakpoint
ALTER TABLE "workspace_users" ADD COLUMN "access_removed_entry" jsonb;