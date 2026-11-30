ALTER TABLE "notice_edits" DROP CONSTRAINT "notice_edits_field_check";--> statement-breakpoint
ALTER TABLE "notice_reviews" DROP CONSTRAINT "notice_reviews_language_check";--> statement-breakpoint
ALTER TABLE "workspace_posts" DROP CONSTRAINT "workspace_posts_language_check";--> statement-breakpoint
ALTER TABLE "shield_settings" DROP CONSTRAINT "shield_settings_language_check";--> statement-breakpoint
ALTER TABLE "push_subscriptions" DROP CONSTRAINT "push_subscriptions_language_check";--> statement-breakpoint
ALTER TABLE "feedback" DROP CONSTRAINT "feedback_language_check";--> statement-breakpoint
ALTER TABLE "notice_edits" ADD CONSTRAINT "notice_edits_field_check" CHECK ("notice_edits"."field" in ('title', 'en', 'pt-BR', 'fr', 'ru', 'for_members', 'ends_on'));--> statement-breakpoint
ALTER TABLE "notice_reviews" ADD CONSTRAINT "notice_reviews_language_check" CHECK ("notice_reviews"."language" in ('en', 'pt-BR', 'fr', 'ru'));--> statement-breakpoint
ALTER TABLE "workspace_posts" ADD CONSTRAINT "workspace_posts_language_check" CHECK ("workspace_posts"."language" in ('en', 'pt-BR', 'fr', 'ru'));--> statement-breakpoint
ALTER TABLE "shield_settings" ADD CONSTRAINT "shield_settings_language_check" CHECK ("shield_settings"."language" in ('en', 'pt-BR', 'fr', 'ru'));--> statement-breakpoint
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_language_check" CHECK ("push_subscriptions"."language" in ('en', 'pt-BR', 'fr', 'ru'));--> statement-breakpoint
ALTER TABLE "feedback" ADD CONSTRAINT "feedback_language_check" CHECK ("feedback"."language" in ('en', 'pt-BR', 'fr', 'ru'));