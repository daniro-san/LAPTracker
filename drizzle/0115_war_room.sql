-- Issue 1029, D187: the war room (PR 1, rooms and membership). Three new tables, no existing table changed.
CREATE TABLE "war_room_alliances" (
	"room_id" integer NOT NULL,
	"union_id" bigint NOT NULL,
	"state" text NOT NULL,
	"invited_by" bigint,
	"invited_at" timestamp with time zone NOT NULL,
	"accepted_at" timestamp with time zone,
	CONSTRAINT "war_room_alliances_room_id_union_id_pk" PRIMARY KEY("room_id","union_id"),
	CONSTRAINT "war_room_alliances_state_check" CHECK ("war_room_alliances"."state" in ('invited', 'accepted'))
);
--> statement-breakpoint
CREATE TABLE "war_room_votes" (
	"room_id" integer NOT NULL,
	"target_union_id" bigint NOT NULL,
	"union_id" bigint NOT NULL,
	"opened_at" timestamp with time zone NOT NULL,
	"cast_at" timestamp with time zone NOT NULL,
	CONSTRAINT "war_room_votes_room_id_target_union_id_union_id_pk" PRIMARY KEY("room_id","target_union_id","union_id"),
	CONSTRAINT "war_room_votes_not_self_check" CHECK ("war_room_votes"."target_union_id" <> "war_room_votes"."union_id")
);
--> statement-breakpoint
CREATE TABLE "war_rooms" (
	"id" serial PRIMARY KEY NOT NULL,
	"request_id" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"changed_at" timestamp with time zone NOT NULL,
	CONSTRAINT "war_rooms_request_id_unique" UNIQUE("request_id")
);
--> statement-breakpoint
ALTER TABLE "war_room_alliances" ADD CONSTRAINT "war_room_alliances_room_id_war_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."war_rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "war_room_votes" ADD CONSTRAINT "war_room_votes_target_fk" FOREIGN KEY ("room_id","target_union_id") REFERENCES "public"."war_room_alliances"("room_id","union_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "war_room_votes" ADD CONSTRAINT "war_room_votes_voter_fk" FOREIGN KEY ("room_id","union_id") REFERENCES "public"."war_room_alliances"("room_id","union_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "war_room_alliances_union_idx" ON "war_room_alliances" USING btree ("union_id");--> statement-breakpoint
CREATE INDEX "war_room_votes_union_idx" ON "war_room_votes" USING btree ("union_id");--> statement-breakpoint
CREATE INDEX "war_rooms_changed_at_idx" ON "war_rooms" USING btree ("changed_at");