ALTER TABLE "player_reads" ADD COLUMN "data_at" timestamp with time zone;--> statement-breakpoint
-- Issue 971: the copy's time of the reads stored so far, from the age their kept answer states. A read whose
-- answer is cleared (D132's 90 days) or states no age keeps an unknown time.
UPDATE "player_reads" SET "data_at" = "read_at" - make_interval(secs => ("raw_json"->>'age_seconds')::float8)
WHERE jsonb_typeof("raw_json"->'age_seconds') = 'number' AND ("raw_json"->>'age_seconds')::float8 >= 0;
