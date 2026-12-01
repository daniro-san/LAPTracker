CREATE TABLE "caravan_asks" (
	"workspace_id" integer NOT NULL,
	"uid" bigint NOT NULL,
	"role" text NOT NULL,
	"asked_at" timestamp with time zone NOT NULL,
	CONSTRAINT "caravan_asks_workspace_id_uid_pk" PRIMARY KEY("workspace_id","uid"),
	CONSTRAINT "caravan_asks_role_check" CHECK ("caravan_asks"."role" in ('coach', 'vip', 'either'))
);
--> statement-breakpoint
ALTER TABLE "caravan_asks" ADD CONSTRAINT "caravan_asks_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;