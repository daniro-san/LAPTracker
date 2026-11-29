CREATE TABLE "ranks_board_reads" (
	"id" serial PRIMARY KEY NOT NULL,
	"server" integer NOT NULL,
	"read_at" timestamp with time zone NOT NULL,
	"raw_json" jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "raid_opponents" ADD COLUMN "raw_json" jsonb;--> statement-breakpoint
ALTER TABLE "raid_reads" ADD COLUMN "raw_json" jsonb;--> statement-breakpoint
ALTER TABLE "kvk_reads" ADD COLUMN "raw_json" jsonb;--> statement-breakpoint
ALTER TABLE "kvk_suggestions" ADD COLUMN "raw_json" jsonb;