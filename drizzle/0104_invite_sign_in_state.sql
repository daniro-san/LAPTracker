ALTER TABLE "alliance_invites" ADD COLUMN "sign_in_hash" text;--> statement-breakpoint
ALTER TABLE "alliance_invites" ADD COLUMN "sign_in_expires_at" timestamp with time zone;