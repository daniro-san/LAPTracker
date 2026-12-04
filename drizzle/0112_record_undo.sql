ALTER TABLE "kvk_claims" ADD COLUMN "id" serial NOT NULL;--> statement-breakpoint
ALTER TABLE "kvk_claims" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "kvk_claims" ADD COLUMN "deleted_by" integer;--> statement-breakpoint
ALTER TABLE "kvk_claims" ADD COLUMN "delete_request_id" text;--> statement-breakpoint
ALTER TABLE "alliance_duel_points" ADD COLUMN "draft_id" integer;--> statement-breakpoint
ALTER TABLE "alliance_duel_points" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "alliance_duel_points" ADD COLUMN "deleted_by" integer;--> statement-breakpoint
ALTER TABLE "alliance_duel_points" ADD COLUMN "delete_request_id" text;--> statement-breakpoint
ALTER TABLE "kvk_claims" ADD CONSTRAINT "kvk_claims_deleted_by_ws_fk" FOREIGN KEY ("workspace_id","deleted_by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("deleted_by") ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alliance_duel_points" ADD CONSTRAINT "alliance_duel_points_deleted_by_ws_fk" FOREIGN KEY ("workspace_id","deleted_by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("deleted_by") ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kvk_claims" ADD CONSTRAINT "kvk_claims_id_unique" UNIQUE("id");