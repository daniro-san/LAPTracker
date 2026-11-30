ALTER TABLE "events" ADD COLUMN "side" text;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "fought_on_server" integer;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_side_check" CHECK ("events"."side" in ('attack', 'defence'));--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_fought_on_server_check" CHECK ("events"."fought_on_server" between 1 and 9999);