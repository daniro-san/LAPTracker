-- Issue 496: composite workspace foreign keys. Hand-ordered after drizzle-kit generate: the parents' unique
-- (workspace_id, id) first, then the old one-column keys out and the composite keys in, NOT VALID so no table
-- is scanned while the locks are held; 0111 validates them. SET NULL names only the parent column, so
-- workspace_id (not null) is never cleared (drizzle-kit cannot write the column list).
SET LOCAL lock_timeout = '5s';--> statement-breakpoint
ALTER TABLE "workspace_users" ADD CONSTRAINT "workspace_users_workspace_id_id_unique" UNIQUE("workspace_id","id");--> statement-breakpoint
ALTER TABLE "calendar_entries" ADD CONSTRAINT "calendar_entries_workspace_id_id_unique" UNIQUE("workspace_id","id");--> statement-breakpoint
ALTER TABLE "roll_calls" ADD CONSTRAINT "roll_calls_workspace_id_id_unique" UNIQUE("workspace_id","id");--> statement-breakpoint
ALTER TABLE "notice_reviews" ADD CONSTRAINT "notice_reviews_workspace_id_id_unique" UNIQUE("workspace_id","id");--> statement-breakpoint
ALTER TABLE "notices" ADD CONSTRAINT "notices_workspace_id_id_unique" UNIQUE("workspace_id","id");--> statement-breakpoint
ALTER TABLE "screenshot_drafts" ADD CONSTRAINT "screenshot_drafts_workspace_id_id_unique" UNIQUE("workspace_id","id");--> statement-breakpoint
ALTER TABLE "member_facts" DROP CONSTRAINT "member_facts_written_by_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "member_follow_ups" DROP CONSTRAINT "member_follow_ups_written_by_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "member_follow_ups" DROP CONSTRAINT "member_follow_ups_deleted_by_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "member_self_reports" DROP CONSTRAINT "member_self_reports_user_id_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "member_self_reports" DROP CONSTRAINT "member_self_reports_seen_by_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "name_aliases" DROP CONSTRAINT "name_aliases_confirmed_by_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "pending_members" DROP CONSTRAINT "pending_members_created_by_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "pending_members" DROP CONSTRAINT "pending_members_deleted_by_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "workspace_sessions" DROP CONSTRAINT "workspace_sessions_workspace_user_id_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "calendar_entries" DROP CONSTRAINT "calendar_entries_created_by_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "calendar_entries" DROP CONSTRAINT "calendar_entries_notice_id_notices_id_fk";--> statement-breakpoint
ALTER TABLE "calendar_entries" DROP CONSTRAINT "calendar_entries_deleted_by_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "calendar_occurrences" DROP CONSTRAINT "calendar_occurrences_entry_id_calendar_entries_id_fk";--> statement-breakpoint
ALTER TABLE "garrison_plans" DROP CONSTRAINT "garrison_plans_entry_id_calendar_entries_id_fk";--> statement-breakpoint
ALTER TABLE "garrison_plans" DROP CONSTRAINT "garrison_plans_saved_by_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "garrison_plans" DROP CONSTRAINT "garrison_plans_posted_by_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "kvk_claims" DROP CONSTRAINT "kvk_claims_entry_id_calendar_entries_id_fk";--> statement-breakpoint
ALTER TABLE "kvk_plans" DROP CONSTRAINT "kvk_plans_entry_id_calendar_entries_id_fk";--> statement-breakpoint
ALTER TABLE "kvk_plans" DROP CONSTRAINT "kvk_plans_saved_by_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "kvk_plans" DROP CONSTRAINT "kvk_plans_notice_id_notices_id_fk";--> statement-breakpoint
ALTER TABLE "map_plans" DROP CONSTRAINT "map_plans_created_by_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "map_plans" DROP CONSTRAINT "map_plans_updated_by_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "map_plans" DROP CONSTRAINT "map_plans_deleted_by_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "roll_calls" DROP CONSTRAINT "roll_calls_entry_id_calendar_entries_id_fk";--> statement-breakpoint
ALTER TABLE "roll_calls" DROP CONSTRAINT "roll_calls_created_by_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "roll_calls" DROP CONSTRAINT "roll_calls_deleted_by_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "roll_calls" DROP CONSTRAINT "roll_calls_archived_by_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "notice_edits" DROP CONSTRAINT "notice_edits_notice_id_notices_id_fk";--> statement-breakpoint
ALTER TABLE "notice_edits" DROP CONSTRAINT "notice_edits_edited_by_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "notice_pictures" DROP CONSTRAINT "notice_pictures_notice_id_notices_id_fk";--> statement-breakpoint
ALTER TABLE "notice_pictures" DROP CONSTRAINT "notice_pictures_added_by_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "notice_pictures" DROP CONSTRAINT "notice_pictures_copied_from_notices_id_fk";--> statement-breakpoint
ALTER TABLE "notice_pictures" DROP CONSTRAINT "notice_pictures_kept_by_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "notice_publishes" DROP CONSTRAINT "notice_publishes_notice_id_notices_id_fk";--> statement-breakpoint
ALTER TABLE "notice_publishes" DROP CONSTRAINT "notice_publishes_published_by_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "notice_review_outcomes" DROP CONSTRAINT "notice_review_outcomes_review_id_notice_reviews_id_fk";--> statement-breakpoint
ALTER TABLE "notice_review_outcomes" DROP CONSTRAINT "notice_review_outcomes_by_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "notice_reviews" DROP CONSTRAINT "notice_reviews_notice_id_notices_id_fk";--> statement-breakpoint
ALTER TABLE "notice_reviews" DROP CONSTRAINT "notice_reviews_reviewer_id_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "notice_reviews" DROP CONSTRAINT "notice_reviews_asked_by_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "notice_reviews" DROP CONSTRAINT "notice_reviews_deleted_by_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "notices" DROP CONSTRAINT "notices_created_by_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "notices" DROP CONSTRAINT "notices_updated_by_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "notices" DROP CONSTRAINT "notices_deleted_by_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "notices" DROP CONSTRAINT "notices_restored_by_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "theft_attackers" DROP CONSTRAINT "theft_attackers_set_by_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "theft_follow_ups" DROP CONSTRAINT "theft_follow_ups_changed_by_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "thefts" DROP CONSTRAINT "thefts_created_by_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "thefts" DROP CONSTRAINT "thefts_deleted_by_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "alliance_duel_points" DROP CONSTRAINT "alliance_duel_points_saved_by_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "discord_pictures" DROP CONSTRAINT "discord_pictures_draft_id_screenshot_drafts_id_fk";--> statement-breakpoint
ALTER TABLE "screenshot_checks" DROP CONSTRAINT "screenshot_checks_saved_by_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "screenshot_drafts" DROP CONSTRAINT "screenshot_drafts_done_by_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "alliance_links" DROP CONSTRAINT "alliance_links_rotated_by_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "start_here" DROP CONSTRAINT "start_here_updated_by_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "thanks_shares" DROP CONSTRAINT "thanks_shares_shared_by_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "workspace_key_changes" DROP CONSTRAINT "workspace_key_changes_changed_by_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "workspace_data_events" DROP CONSTRAINT "workspace_data_events_by_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "workspace_glossary" DROP CONSTRAINT "workspace_glossary_updated_by_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "workspace_post_touches" DROP CONSTRAINT "workspace_post_touches_updated_by_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "workspace_posts" DROP CONSTRAINT "workspace_posts_updated_by_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "workspace_webhooks" DROP CONSTRAINT "workspace_webhooks_saved_by_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "raid_opponents" DROP CONSTRAINT "raid_opponents_set_by_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "shield_settings" DROP CONSTRAINT "shield_settings_updated_by_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "push_subscriptions" DROP CONSTRAINT "push_subscriptions_workspace_user_id_workspace_users_id_fk";--> statement-breakpoint
ALTER TABLE "member_facts" ADD CONSTRAINT "member_facts_written_by_ws_fk" FOREIGN KEY ("workspace_id","written_by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("written_by") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "member_follow_ups" ADD CONSTRAINT "member_follow_ups_written_by_ws_fk" FOREIGN KEY ("workspace_id","written_by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("written_by") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "member_follow_ups" ADD CONSTRAINT "member_follow_ups_deleted_by_ws_fk" FOREIGN KEY ("workspace_id","deleted_by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("deleted_by") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "member_self_reports" ADD CONSTRAINT "member_self_reports_user_id_ws_fk" FOREIGN KEY ("workspace_id","user_id") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE cascade ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "member_self_reports" ADD CONSTRAINT "member_self_reports_seen_by_ws_fk" FOREIGN KEY ("workspace_id","seen_by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("seen_by") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "name_aliases" ADD CONSTRAINT "name_aliases_confirmed_by_ws_fk" FOREIGN KEY ("workspace_id","confirmed_by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("confirmed_by") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "pending_members" ADD CONSTRAINT "pending_members_created_by_ws_fk" FOREIGN KEY ("workspace_id","created_by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("created_by") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "pending_members" ADD CONSTRAINT "pending_members_deleted_by_ws_fk" FOREIGN KEY ("workspace_id","deleted_by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("deleted_by") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "workspace_sessions" ADD CONSTRAINT "workspace_sessions_workspace_user_id_ws_fk" FOREIGN KEY ("workspace_id","workspace_user_id") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE cascade ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "calendar_entries" ADD CONSTRAINT "calendar_entries_created_by_ws_fk" FOREIGN KEY ("workspace_id","created_by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("created_by") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "calendar_entries" ADD CONSTRAINT "calendar_entries_notice_id_ws_fk" FOREIGN KEY ("workspace_id","notice_id") REFERENCES "public"."notices"("workspace_id","id") ON DELETE SET NULL ("notice_id") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "calendar_entries" ADD CONSTRAINT "calendar_entries_deleted_by_ws_fk" FOREIGN KEY ("workspace_id","deleted_by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("deleted_by") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "calendar_occurrences" ADD CONSTRAINT "calendar_occurrences_entry_id_ws_fk" FOREIGN KEY ("workspace_id","entry_id") REFERENCES "public"."calendar_entries"("workspace_id","id") ON DELETE cascade ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "garrison_plans" ADD CONSTRAINT "garrison_plans_entry_id_ws_fk" FOREIGN KEY ("workspace_id","entry_id") REFERENCES "public"."calendar_entries"("workspace_id","id") ON DELETE cascade ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "garrison_plans" ADD CONSTRAINT "garrison_plans_saved_by_ws_fk" FOREIGN KEY ("workspace_id","saved_by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("saved_by") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "garrison_plans" ADD CONSTRAINT "garrison_plans_posted_by_ws_fk" FOREIGN KEY ("workspace_id","posted_by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("posted_by") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "kvk_claims" ADD CONSTRAINT "kvk_claims_entry_id_ws_fk" FOREIGN KEY ("workspace_id","entry_id") REFERENCES "public"."calendar_entries"("workspace_id","id") ON DELETE cascade ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "kvk_plans" ADD CONSTRAINT "kvk_plans_entry_id_ws_fk" FOREIGN KEY ("workspace_id","entry_id") REFERENCES "public"."calendar_entries"("workspace_id","id") ON DELETE cascade ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "kvk_plans" ADD CONSTRAINT "kvk_plans_saved_by_ws_fk" FOREIGN KEY ("workspace_id","saved_by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("saved_by") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "kvk_plans" ADD CONSTRAINT "kvk_plans_notice_id_ws_fk" FOREIGN KEY ("workspace_id","notice_id") REFERENCES "public"."notices"("workspace_id","id") ON DELETE SET NULL ("notice_id") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "map_plans" ADD CONSTRAINT "map_plans_created_by_ws_fk" FOREIGN KEY ("workspace_id","created_by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("created_by") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "map_plans" ADD CONSTRAINT "map_plans_updated_by_ws_fk" FOREIGN KEY ("workspace_id","updated_by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("updated_by") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "map_plans" ADD CONSTRAINT "map_plans_deleted_by_ws_fk" FOREIGN KEY ("workspace_id","deleted_by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("deleted_by") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "roll_calls" ADD CONSTRAINT "roll_calls_entry_id_ws_fk" FOREIGN KEY ("workspace_id","entry_id") REFERENCES "public"."calendar_entries"("workspace_id","id") ON DELETE SET NULL ("entry_id") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "roll_calls" ADD CONSTRAINT "roll_calls_created_by_ws_fk" FOREIGN KEY ("workspace_id","created_by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("created_by") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "roll_calls" ADD CONSTRAINT "roll_calls_deleted_by_ws_fk" FOREIGN KEY ("workspace_id","deleted_by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("deleted_by") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "roll_calls" ADD CONSTRAINT "roll_calls_archived_by_ws_fk" FOREIGN KEY ("workspace_id","archived_by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("archived_by") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "notice_edits" ADD CONSTRAINT "notice_edits_notice_id_ws_fk" FOREIGN KEY ("workspace_id","notice_id") REFERENCES "public"."notices"("workspace_id","id") ON DELETE cascade ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "notice_edits" ADD CONSTRAINT "notice_edits_edited_by_ws_fk" FOREIGN KEY ("workspace_id","edited_by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("edited_by") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "notice_pictures" ADD CONSTRAINT "notice_pictures_notice_id_ws_fk" FOREIGN KEY ("workspace_id","notice_id") REFERENCES "public"."notices"("workspace_id","id") ON DELETE cascade ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "notice_pictures" ADD CONSTRAINT "notice_pictures_added_by_ws_fk" FOREIGN KEY ("workspace_id","added_by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("added_by") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "notice_pictures" ADD CONSTRAINT "notice_pictures_copied_from_ws_fk" FOREIGN KEY ("workspace_id","copied_from") REFERENCES "public"."notices"("workspace_id","id") ON DELETE SET NULL ("copied_from") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "notice_pictures" ADD CONSTRAINT "notice_pictures_kept_by_ws_fk" FOREIGN KEY ("workspace_id","kept_by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("kept_by") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "notice_publishes" ADD CONSTRAINT "notice_publishes_notice_id_ws_fk" FOREIGN KEY ("workspace_id","notice_id") REFERENCES "public"."notices"("workspace_id","id") ON DELETE cascade ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "notice_publishes" ADD CONSTRAINT "notice_publishes_published_by_ws_fk" FOREIGN KEY ("workspace_id","published_by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("published_by") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "notice_review_outcomes" ADD CONSTRAINT "notice_review_outcomes_review_id_ws_fk" FOREIGN KEY ("workspace_id","review_id") REFERENCES "public"."notice_reviews"("workspace_id","id") ON DELETE cascade ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "notice_review_outcomes" ADD CONSTRAINT "notice_review_outcomes_by_ws_fk" FOREIGN KEY ("workspace_id","by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("by") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "notice_reviews" ADD CONSTRAINT "notice_reviews_notice_id_ws_fk" FOREIGN KEY ("workspace_id","notice_id") REFERENCES "public"."notices"("workspace_id","id") ON DELETE cascade ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "notice_reviews" ADD CONSTRAINT "notice_reviews_reviewer_id_ws_fk" FOREIGN KEY ("workspace_id","reviewer_id") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("reviewer_id") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "notice_reviews" ADD CONSTRAINT "notice_reviews_asked_by_ws_fk" FOREIGN KEY ("workspace_id","asked_by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("asked_by") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "notice_reviews" ADD CONSTRAINT "notice_reviews_deleted_by_ws_fk" FOREIGN KEY ("workspace_id","deleted_by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("deleted_by") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "notices" ADD CONSTRAINT "notices_created_by_ws_fk" FOREIGN KEY ("workspace_id","created_by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("created_by") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "notices" ADD CONSTRAINT "notices_updated_by_ws_fk" FOREIGN KEY ("workspace_id","updated_by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("updated_by") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "notices" ADD CONSTRAINT "notices_deleted_by_ws_fk" FOREIGN KEY ("workspace_id","deleted_by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("deleted_by") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "notices" ADD CONSTRAINT "notices_restored_by_ws_fk" FOREIGN KEY ("workspace_id","restored_by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("restored_by") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "theft_attackers" ADD CONSTRAINT "theft_attackers_set_by_ws_fk" FOREIGN KEY ("workspace_id","set_by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("set_by") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "theft_follow_ups" ADD CONSTRAINT "theft_follow_ups_changed_by_ws_fk" FOREIGN KEY ("workspace_id","changed_by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("changed_by") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "thefts" ADD CONSTRAINT "thefts_created_by_ws_fk" FOREIGN KEY ("workspace_id","created_by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("created_by") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "thefts" ADD CONSTRAINT "thefts_deleted_by_ws_fk" FOREIGN KEY ("workspace_id","deleted_by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("deleted_by") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "alliance_duel_points" ADD CONSTRAINT "alliance_duel_points_saved_by_ws_fk" FOREIGN KEY ("workspace_id","saved_by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("saved_by") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "discord_pictures" ADD CONSTRAINT "discord_pictures_draft_id_ws_fk" FOREIGN KEY ("workspace_id","draft_id") REFERENCES "public"."screenshot_drafts"("workspace_id","id") ON DELETE cascade ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "screenshot_checks" ADD CONSTRAINT "screenshot_checks_saved_by_ws_fk" FOREIGN KEY ("workspace_id","saved_by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("saved_by") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "screenshot_drafts" ADD CONSTRAINT "screenshot_drafts_done_by_ws_fk" FOREIGN KEY ("workspace_id","done_by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("done_by") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "alliance_links" ADD CONSTRAINT "alliance_links_rotated_by_ws_fk" FOREIGN KEY ("workspace_id","rotated_by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("rotated_by") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "start_here" ADD CONSTRAINT "start_here_updated_by_ws_fk" FOREIGN KEY ("workspace_id","updated_by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("updated_by") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "thanks_shares" ADD CONSTRAINT "thanks_shares_shared_by_ws_fk" FOREIGN KEY ("workspace_id","shared_by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("shared_by") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "workspace_key_changes" ADD CONSTRAINT "workspace_key_changes_changed_by_ws_fk" FOREIGN KEY ("workspace_id","changed_by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("changed_by") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "workspace_data_events" ADD CONSTRAINT "workspace_data_events_by_ws_fk" FOREIGN KEY ("workspace_id","by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("by") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "workspace_glossary" ADD CONSTRAINT "workspace_glossary_updated_by_ws_fk" FOREIGN KEY ("workspace_id","updated_by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("updated_by") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "workspace_post_touches" ADD CONSTRAINT "workspace_post_touches_updated_by_ws_fk" FOREIGN KEY ("workspace_id","updated_by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("updated_by") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "workspace_posts" ADD CONSTRAINT "workspace_posts_updated_by_ws_fk" FOREIGN KEY ("workspace_id","updated_by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("updated_by") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "workspace_webhooks" ADD CONSTRAINT "workspace_webhooks_saved_by_ws_fk" FOREIGN KEY ("workspace_id","saved_by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("saved_by") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "raid_opponents" ADD CONSTRAINT "raid_opponents_set_by_ws_fk" FOREIGN KEY ("workspace_id","set_by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("set_by") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "shield_settings" ADD CONSTRAINT "shield_settings_updated_by_ws_fk" FOREIGN KEY ("workspace_id","updated_by") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE SET NULL ("updated_by") ON UPDATE no action NOT VALID;--> statement-breakpoint
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_workspace_user_id_ws_fk" FOREIGN KEY ("workspace_id","workspace_user_id") REFERENCES "public"."workspace_users"("workspace_id","id") ON DELETE cascade ON UPDATE no action NOT VALID;
