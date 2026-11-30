# feat/1064-analytics-gaps

Part of #1064 (items 1–12; item 8 is a plan definition with no code).

## Built
- **Sections** (`lib/analytics/sanitise.ts`): `insights`, `settings`, `plans`, `recruit`, `requests`, `whats-new` join `SECTIONS`. Calendar's own pages are sections of their own: `/calendar/kvk` is `kvk-plan`, `/calendar/caravans` is `caravans`, `/calendar/garrison` is `garrison`. Off `/w/<slug>`, `before_send` now also removes `language`.
- **Browser events** (`lib/analytics/events.ts`, each a closed list):
  - `ws_opponent_card_viewed` (no properties): the Opponent card's heading comes on screen with an opponent set, on Home and on the KvK plan (`KvkOpponent.tsx`).
  - `ws_kvk_plan_picker_opened` `{ role_picked: boolean }`: sent when a role's "Add people" sheet closes; true when anyone was added in it (`KvkPlanEditor.tsx`).
  - `ws_kvk_map_used` `{ action: open | follow_member | timeline_step | true_scale }`: `open` and `true_scale` when the map card comes on screen (`InsightsKvkMap.tsx`); `follow_member` when a member is chosen on the true-scale map (`KvkMapFollow.tsx`); `timeline_step` when a member's timeline opens in their sheet (`KvkMapTimeline.tsx`). Once per action per page path (`kvk-map-used.ts`).
  - `ws_debrief_viewed` `{ card: might_lost | kill_times | mud }`: the debrief's might lines (inside the thanks card, only when shown), When the kills came, and Fighting in the mud, each once when its heading comes on screen.
  - `public_view_changed` `{ control: quick_range | kills_by_time | mud }`: a tap on an element with `data-view-control` (`RangeForm.tsx`: quick ranges and the From/To button; `KvkMud.tsx`: a reading's summary, counted only as it opens). One capture-phase click listener in `PostHogAnalytics.tsx` calls `trackViewControl`, which sends only names in `PUBLIC_VIEW_CONTROLS`.
- **`Seen.tsx`**: one client component for "this card came on screen" (IntersectionObserver on the heading's id, once per mount, renders nothing). The server-rendered cards stay server components. It serves the Opponent card, the three debrief cards and the map's `open` / `true_scale`.
- **Server** (`lib/analytics/server.ts`):
  - `DESK_FEATURES` gains `caravan` and `insights`;
  - `ws_action` gains `standby?: boolean`;
  - new server event `alliance_link_opened`: no properties of its own; `workspace`, `alliance` and `area` only; the fixed server id; `$process_person_profile: false`. Its type requires `where` and allows no `person`.
  - `ownProperties`' officer branch moved into `officerAction` (lint complexity limit).
- **Caravan saves**: `/api/w/[slug]/calendar` counts an edit whose changes include `coach`, `second` or `standby` as `caravan` / `save` with `standby` (whether the standby list changed). Every other edit stays `calendar` / `edit`. The rule is `editCounted` in `lib/private/calendar-model.ts`.
- **Debrief card**: `/api/w/[slug]/insights/debrief/card` answers through `withActionEvent(…, "insights", "download", …)`, so a 200 PNG counts.
- **Alliance link**: `/w/[slug]/link` sends `alliance_link_opened` with `sendLater` once the door let the link in and the board is on. Built from the slug and the alliance label only, never `k` or the IP.
- **Language**: `AnalyticsPersonProps` and `analyticsPerson` carry `language` (the page's `DeskLanguage`). `registerWorkspace` registers it as a super property, `identify` puts it on the profile, and `WORKSPACE_PROPERTIES` includes it, so sign-out and `followPath` unregister it.
- **Self-report `alliance`**: the cause was that the Me page (`/w/[slug]/board/me`) never rendered `AnalyticsPerson`, so neither `alliance` nor the person was registered there. `BoardPerson` moved from the board page to `app/(private)/_ui/BoardAccount.tsx` (next to `boardFrame`, which both pages use). The board page and the Me page now both render it.
- **Docs**: see "Docs stay true" below.

## Decisions
- `role_picked` is sent when the sheet closes (the event name says "opened", the issue asks for a boolean that can only be known at close). One event per sheet session.
- `ws_opponent_card_viewed` is sent only when an opponent is set. The "no opponent set" card says nothing about use.
- `timeline_step` = a member's timeline opened in their sheet (`MemberTimeline` mounted). The issue places it in `KvkMapTimeline.tsx`, and that is the timeline's one user action there. Taps on a place in the timeline (`GhostPlace.tsx`) are not counted.
- "Once per view" for the map actions = once per action per `location.pathname`; another KvK or reading on the same Insights page is the same view.
- `kills_by_time` = the From/To form's button. An Enter in the form also fires a click on that button, so it is counted too.
- Item 11: I fixed the definition, not the route. `read_text` counts every successful OCR read (Send screenshots, Read from a screenshot, the garrison's enemy might, the phone's share). The browser events say which. Splitting the action would change a number /admin's Activity (D145, "screenshots read") already shows.
- Item 8: no code. Visitors who said "Allow" already keep PostHog's id in its cookie across days; cookieless visitors get a new daily hash. The plan now defines the insight: Retention on public `$pageview` with `$cookieless_mode` not set.
- Language on the person profile is set by `identify` only, as `tier` and `workspace` are. A desk page load has memory persistence and a new random id, so `identify` runs on every load. A language switch reaches the profile on the next full page load. The super property follows at once (the effect depends on `language`).

## Deviations
- None from the task's list. Item 8 is plan text only, as above.

## Verified
- `pnpm vitest run lib/analytics app/(private)/_ui/kvk-map-used.test.ts lib/private/desk-action.test.ts`: 39 passed.
- Deliberate breaks, each restored and its SHA-256 compared (all matched):
  1. `insights` dropped from SECTIONS → sanitise test fails;
  2. `/calendar/kvk` mapped to `calendar` → fails;
  3. `language` kept off `/w` → fails;
  4. `language` not registered → events test fails;
  5. `language` not on the profile → fails;
  6. `language` not in WORKSPACE_PROPERTIES → posthog and events tests fail (2);
  7. person without `language` → person test fails;
  8. `alliance_link_opened` carrying an `ip` → server test fails;
  9. `standby` dropped from the wire → fails;
  10. `editCounted` standby always false → desk-action test fails;
  11. a mud reading counted as it closes → events test fails;
  12. an unknown `data-view-control` sent → fails;
  13. map actions not deduped → kvk-map-used test fails;
  14. a plan row renamed → the plan tests fail (2);
  15. type level: `ws_kvk_map_used` allowing `uid?: number` → `tsc` fails twice on events.test.ts's closed-list checks.
- `pnpm check` (through heavy.sh, on commit 987e5f4c): exit 0; Vitest 527 files, 3600 passed, 27 skipped.
- e2e (heavy.sh, own Postgres 18 on 127.0.0.1:54364, ports 3564–3566 and 54564, phone and wide projects): `board`, `self-report`, `desk-insights`, `desk-kvk`, `desk-calendar`, `public`, `isolation`: 92 passed, 1 skipped, exit 0. The e2e environment has PostHog off, so these prove the pages still work; they do not prove that events are sent.

## Open issues
- Person profiles made before 2026-11-30 20:03 UTC still hold `$geoip_*` / `$initial_geoip_*`. Clearing them is optional (owner).
- The "New desk features in use", "Picker to pick", "Desk language", "Public views" and "Returning public visitors" insights are defined in the plan but not yet built in PostHog (dashboard 2397661).

## Next
- Build the five insights above on dashboard 2397661 after release.
- Read `calendar` / `edit` across 2026-11-30: caravan picks moved to `caravan` / `save`.
- Follow-up (not done here): the alliance link page (`/w/[slug]/link`) is still `section` `other` on its page views; the server event covers opens.

## Docs stay true
- `docs/analytics/tracking-plan.md`: rules (`section`, `language`), Who is counted (profile, GeoIP off, returning visitors), Desk actions (`calendar`, new `caravan` and `insights` rows, `read_text`), Desk outcomes' `section` list, Members' board (`ws_self_report_sent`), Server-side signals (`alliance_link_opened`), two new sections ("Desk features in use (issue 1064)", "Public page controls (issue 1064)"), Changed.
- `docs/decisions/D115-…`: dated amendment 2026-11-30 (desk language on the profile and events, GeoIP off, returning visitors only with consent). It replaces "Person properties are `tier` … and `workspace`, nothing else".

What was missing from the task prompt? What `role_picked` and `timeline_step` mean exactly, and whether "once per view" for the map means per page load or per KvK/reading shown.

PR: (added by the orchestrator)
