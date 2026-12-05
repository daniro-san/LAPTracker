ALTER TABLE "workspace_users" ADD COLUMN "access_removed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "workspace_users" ADD COLUMN "access_removed_by" integer;--> statement-breakpoint
ALTER TABLE "workspace_users" ADD COLUMN "access_remove_request_id" text;--> statement-breakpoint
ALTER TABLE "workspace_users" ADD COLUMN "access_removed_entry" jsonb;--> statement-breakpoint
ALTER TABLE "workspace_users" ADD COLUMN "player_link_by" integer;--> statement-breakpoint
ALTER TABLE "workspace_users" ADD CONSTRAINT "workspace_users_player_link_by_ws_fk" FOREIGN KEY ("workspace_id","player_link_by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("player_link_by") ON UPDATE no action;