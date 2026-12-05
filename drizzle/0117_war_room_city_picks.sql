-- Issue 1029, D187 decision 6 (PR 3, the city split): the cities each accepted alliance plans to take. A pick
-- goes with its alliance's row in the room (leaving, removal, a deleted workspace). No existing table changed.
-- The city's columns are city_x and city_y: a column named x or y never leaves in a download.
CREATE TABLE "war_room_city_picks" (
	"room_id" integer NOT NULL,
	"union_id" bigint NOT NULL,
	"city_x" smallint NOT NULL,
	"city_y" smallint NOT NULL,
	CONSTRAINT "war_room_city_picks_room_id_union_id_city_x_city_y_pk" PRIMARY KEY("room_id","union_id","city_x","city_y")
);
--> statement-breakpoint
ALTER TABLE "war_room_city_picks" ADD CONSTRAINT "war_room_city_picks_alliance_fk" FOREIGN KEY ("room_id","union_id") REFERENCES "public"."war_room_alliances"("room_id","union_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "war_room_city_picks_union_idx" ON "war_room_city_picks" USING btree ("union_id");