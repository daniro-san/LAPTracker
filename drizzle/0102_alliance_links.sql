CREATE TABLE "alliance_links" (
	"workspace_id" integer PRIMARY KEY NOT NULL,
	"token_hash" text,
	"rotated_at" timestamp with time zone NOT NULL,
	"rotated_by" integer
);
--> statement-breakpoint
ALTER TABLE "alliance_links" ADD CONSTRAINT "alliance_links_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alliance_links" ADD CONSTRAINT "alliance_links_rotated_by_workspace_users_id_fk" FOREIGN KEY ("rotated_by") REFERENCES "public"."workspace_users"("id") ON DELETE set null ON UPDATE no action;