ALTER TABLE "workspace_sessions" DROP CONSTRAINT "workspace_sessions_tier_check";--> statement-breakpoint
ALTER TABLE "workspace_users" ADD COLUMN "allowlist_seat" text DEFAULT 'officer' NOT NULL;--> statement-breakpoint
ALTER TABLE "workspace_sessions" ADD CONSTRAINT "workspace_sessions_tier_check" CHECK ("workspace_sessions"."tier" in ('officer', 'read_only', 'member'));--> statement-breakpoint
ALTER TABLE "workspace_users" ADD CONSTRAINT "workspace_users_allowlist_seat_check" CHECK ("workspace_users"."allowlist_seat" in ('officer', 'read_only'));