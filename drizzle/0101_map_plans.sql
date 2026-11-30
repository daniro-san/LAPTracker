CREATE TABLE "map_plans" (
	"id" serial PRIMARY KEY NOT NULL,
	"workspace_id" integer NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"items" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"rev" integer DEFAULT 1 NOT NULL,
	"created_by" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" integer,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"request_id" text NOT NULL,
	"deleted_at" timestamp with time zone,
	"deleted_by" integer,
	"delete_request_id" text,
	CONSTRAINT "map_plans_kind_check" CHECK ("map_plans"."kind" in ('day', 'kvk'))
);
--> statement-breakpoint
ALTER TABLE "map_plans" ADD CONSTRAINT "map_plans_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "map_plans" ADD CONSTRAINT "map_plans_created_by_workspace_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."workspace_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "map_plans" ADD CONSTRAINT "map_plans_updated_by_workspace_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."workspace_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "map_plans" ADD CONSTRAINT "map_plans_deleted_by_workspace_users_id_fk" FOREIGN KEY ("deleted_by") REFERENCES "public"."workspace_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "map_plans_workspace_idx" ON "map_plans" USING btree ("workspace_id");--> statement-breakpoint
CREATE UNIQUE INDEX "map_plans_request_unique" ON "map_plans" USING btree ("workspace_id","request_id");