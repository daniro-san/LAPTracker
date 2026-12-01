// The custom events (D77): a closed list of names, and properties that are only closed lists of words, so no
// roster value, name or typed text can ride along (events.test.ts proves it at type level). Until PostHog has
// loaded, calls wait for it; when it never loads (previews, `next dev`, tests) or fails to, they do nothing. This module
// does not import posthog-js, so a page that only tracks never downloads it by itself.
import type { PostHog } from "posthog-js";

import type { DeskLanguage } from "../desk-languages";
import type { PushUse } from "../schema-push";
import type { Allowance, Feature } from "../workspace-features";
import type { CountBucket } from "./count-bucket";

/** The workspace languages (D71, lib/desk-languages.ts). */
export type AnalyticsLanguage = DeskLanguage;
/**
 * The Members list's filters and orders (issue 337, D98; lib/private/members-list.ts, which this module may not
 * import). Only the name is sent: never the hour, the language, the search text or the address.
 */
export type MemberFilter =
  | "r4"
  | "ask"
  | "who"
  | "daytime"
  | "night"
  | "language"
  | "order_rank"
  | "order_might"
  | "order_might_asc"
  | "order_kills"
  | "order_kills_asc"
  | "order_squad";

/**
 * What a screenshot sent to the desk was read as (issue 299): `ImportKind` in lib/private/import-kinds.ts,
 * which this module may not import, plus a picture not recognised and a map. The desk passes that type
 * here, so `tsc` fails if a kind is added there and not here.
 */
export type ScreenshotKind =
  | "alliance_duel"
  | "donation"
  | "might"
  | "kills"
  | "secret_ops"
  | "member_update"
  | "damage_event"
  | "undead_mail"
  | "elixir_teams"
  | "unrecognised"
  | "map";

/**
 * A tracker key's state after "Save and test" (D124): `KeyState` in lib/private/tracker-key.ts, which this
 * module may not import. The form passes that type here, so `tsc` fails if a state is added there and not here.
 */
export type TrackerKeyState =
  "off" | "none" | "site" | "ok" | "invalid" | "out_of_quota" | "reenter";

/**
 * Which roll call a mark was on (issue 585): Raid prep (a Raid Shield roll call, D137) or any other. Its URL
 * does not say, so its page views cannot tell it apart.
 */
export type RollCallType = "raid_prep" | "other";

/**
 * The desk pages whose counts open their members (#678: Insights; Raid prep and Roll call come with #691;
 * Home and the read status bar with drilldown batch C).
 */
export type DrilldownSurface =
  "insights" | "raid_prep" | "roll_call" | "home" | "status_bar" | "members";

/**
 * The Insights sets an officer can open (#678; `MemberSet.kind` in lib/private/insights-sets.ts), the
 * `kind` of `ws_drilldown_opened` on Insights: never which range, week or zone, nor a name.
 */
export type InsightsSet =
  "effort_range" | "effort_left_out" | "flow_week" | "tenure" | "zone" | "pulse_reached";

/**
 * The Insights charts that open their next level in their place (D158 rule 7 (b)): a week of the membership
 * flow or of the week's pulse to its days, a day of them (the flow's came-from and went-to bars, the pulse's
 * who lists), a KvK recovery day to its numbers. On Insights only: never which week or day.
 */
export type InsightsLevel = "flow_days" | "pulse_days" | "flow_day" | "pulse_day" | "kvk_day";

/**
 * Raid prep's counts of people behind "Show the n ›" (#691): "To remind", "Mark ✓ the n seen" and "Check by
 * hand" (#726).
 */
export type RaidPrepSet = "remind" | "accept" | "hand";

/** The chip a Roll call card's count opened its marking page on (#691): "To mark", ✗ or ✓. */
export type RollCallSet = "todo" | "no" | "yes";

/**
 * Home's counts of people (drilldown batch C): a Recent activity "added n new members" fold opened, or
 * "n already noted by officers" tapped (to Follow-up's "Noted this week").
 */
export type HomeSet = "new_members" | "noted";

/** Each surface with its own closed list of kinds, so a kind never rides on another page's event. */
type DrilldownOpened = { count_bucket: CountBucket } & (
  | { surface: Extract<DrilldownSurface, "insights">; kind: InsightsSet | InsightsLevel }
  | { surface: Extract<DrilldownSurface, "raid_prep">; kind: RaidPrepSet }
  | { surface: Extract<DrilldownSurface, "roll_call">; kind: RollCallSet }
  | { surface: Extract<DrilldownSurface, "home">; kind: HomeSet }
  /** The Raid Shield check's line: "Raid prep ›" tapped, its bucket the members seen with a shield. */
  | { surface: Extract<DrilldownSurface, "status_bar">; kind: "shield" }
  /** Members opened on an Insights set (`?set=`, D158): "Open these n in Members ›" or a link past 60. */
  | { surface: Extract<DrilldownSurface, "members">; kind: InsightsSet }
);

/** The members' board's sections (D105; `data-board-section` in BoardSections.tsx). */
export type BoardSection = "week" | "notices" | "start_here";

/** Where a public count was tapped to open the people behind it: a ledger row's `+3 joined · −2 left`, a
 * split's "Came in with / Went with" line (ledger or alliance page), a War turnout or a Kill share row; or
 * where a chart's column opened its next level (D158 rule 7 (b)): an event's server pulse, the fight clock. */
export type PublicDrilldownSurface =
  "ledger" | "split" | "war_turnout" | "kill_share" | "server_pulse" | "fight_clock";
/**
 * What it opened: the members who joined, who left, or the list by kills gained; or an interval's kills
 * split by alliance.
 */
export type PublicDrilldownKind = "joined" | "left" | "kills" | "alliances";

/**
 * What an officer did on Insights → KvK's map (issue 1064): the map came on screen (`open`), at true scale
 * (`true_scale`, the `kvk-map-a2` flag), a member followed (`follow_member`) or a member's timeline opened in
 * their sheet (`timeline_step`), or the desk map's Now view came on screen (`now_open`, issue 1088). Once per
 * action per page view: never who, which reading or where.
 */
export type KvkMapAction = "open" | "follow_member" | "timeline_step" | "true_scale" | "now_open";

/** The KvK debrief's newer cards (issue 1064): the might lines under the thanks, When the kills came, the mud. */
export type DebriefCard = "might_lost" | "kill_times" | "mud";

/**
 * A public page's view control tapped (issue 1064): a quick range of Kills by time, its From / To "Show",
 * or a reading of Fighting in the mud opened. Each carries `data-view-control` with its name.
 */
export const PUBLIC_VIEW_CONTROLS = ["quick_range", "kills_by_time", "mud"] as const;
export type PublicViewControl = (typeof PUBLIC_VIEW_CONTROLS)[number];

type NoProperties = Record<string, never>;

/**
 * Why a weekly thanks stopped (issue 781): the writing help's or the share route's code, `empty` (no text to
 * share), `lost` (no answer came) or `failed` (any other). A code only, never the text or a name.
 */
export type ThanksFailure =
  "empty" | "posting" | "recent" | "not_set_up" | "busy" | "signed_out" | "lost" | "failed";

export interface AnalyticsEvents {
  ws_sign_in_completed: NoProperties;
  ws_first_use_done: NoProperties;
  ws_first_use_skipped: NoProperties;
  ws_copy_spreadsheet: NoProperties;
  ws_filter_used: { filter: MemberFilter };
  ws_language_switched: { language: AnalyticsLanguage };
  /** A member's facts saved from the card's editor (D80); nothing about the member or the values. */
  ws_facts_saved: NoProperties;
  /** A sheet imported once every row was matched or dismissed (D80). */
  ws_sheet_imported: NoProperties;
  /** A notice's Translate filled drafts (D81); nothing about the text. */
  ws_notice_translated: NoProperties;
  /** One picture read from the desk's "Send screenshots": its type only, nothing it showed. */
  ws_screenshot_sent: { kind: ScreenshotKind };
  /** A draft saved: its type only. */
  ws_draft_saved: { kind: ScreenshotKind };
  // D115, docs/analytics/tracking-plan.md: each answers one product question there.
  /** A draft discarded from its review: its type only. */
  ws_draft_discarded: { kind: ScreenshotKind };
  /** "Send screenshots" given pictures (issue 781), before any is read: nothing about them. */
  ws_screenshot_started: NoProperties;
  /**
   * "Send screenshots" made no draft: no picture read (`read`), the drafts' request failed (`drafts`), more
   * pictures than allowed (`too_many`), or the session ended on the way (`signed_out`, issue 781).
   */
  ws_screenshot_failed: { stage: "read" | "drafts" | "too_many" | "signed_out" };
  /** Members' "Paste updates" → Check: a draft made, no line with a name and a value, or the request failed. */
  ws_updates_pasted: { outcome: "draft" | "nothing" | "failed" };
  /** "Read from a screenshot" beside a paste box: where, and whether text came back. */
  ws_text_read: {
    place: "paste_updates" | "facts" | "garrison";
    outcome: "read" | "failed" | "busy";
  };
  /** A notice's "Fit to 1,000" filled a draft (D113). */
  ws_notice_fit: NoProperties;
  /** Translate, Improve writing or Fit gave no draft. */
  ws_notice_ai_failed: { action: "translate" | "improve" | "fit" };
  /** A review asked (D113): for the whole notice or one language, from the team or one officer. */
  ws_review_requested: { scope: "notice" | "language"; to: "team" | "officer" };
  ws_review_approved: NoProperties;
  /** "Publish to Discord" posted (D102): the notice's audience only. */
  ws_notice_published: { audience: "members" | "leaders" };
  /**
   * A roll call mark stored: one tap, "the rest" for everyone left (D103), or the tracker's (D137); on Raid
   * prep or another roll call.
   */
  ws_roll_call_marked: { how: "tap" | "rest" | "tracker"; roll_call: RollCallType };
  /** The weekly thanks shared (D114, issue 404): posted to the board or Discord, or copied for the game. */
  ws_thanks_shared: { to: "game" | "discord" | "board" };
  /** "Share the thanks" opened (issue 781). */
  ws_thanks_started: NoProperties;
  /** The thanks stopped (issue 781): at the writing help's draft, or at a share to the board or Discord. */
  ws_thanks_failed:
    | { stage: "draft"; reason: ThanksFailure }
    | { stage: "share"; to: "discord" | "board"; reason: ThanksFailure };
  /** A ready message copied (D140, issue 516): from a member card or Follow-up's panel, for the game or Discord. */
  ws_message_copied: { where: "card" | "follow_up"; to: "game" | "discord" };
  /**
   * A desk count opened to its members' names (#678): the page, the kind of set and how many it held as a
   * bucket, once per kind per page view; never a name, uid, exact count or range.
   */
  ws_drilldown_opened: DrilldownOpened;
  /** A members' board section came on screen, once per page load. */
  ws_board_section_viewed: { board_section: BoardSection };
  /** D154: a member sent their own info to their officers from their own page (no value, no field). */
  ws_self_report_sent: { change: "save" | "remove" };
  /** D179: a member asked for a caravan role from their own page (which role), or withdrew it; never who. */
  ws_caravan_ask_sent: { change: "ask"; role: "coach" | "vip" | "either" } | { change: "withdraw" };
  /**
   * D157: "Send feedback" went through, from the desk or the board, and its kind; never the text. Not `area`,
   * which before_send sets to the page's area on every event.
   */
  feedback_sent: {
    feedback_area: "desk" | "board";
    kind: "idea" | "problem" | "good";
    /** Which button opened the sheet: the floating badge (from 1280) or the one at the end of the page. */
    entry: "badge" | "end";
  };
  /** Alliance settings' Check found the bot in the alliance's Discord server for the first time (D129). */
  ws_bot_installed: NoProperties;
  /** A channel's webhook saved in Alliance settings (D129, D147): which channel only, never the URL. */
  ws_webhook_set: { channel: "leaders" | "members" | "shield" };
  /** "Request a Desk" sent (D130): the rank claimed and whether the newest roster has the name; never the name. */
  ws_access_requested: { claimed_role: "r5" | "r4"; roster_match: "found" | "not_found" };
  /** The owner made an invite link on /admin, for an alliance or by approving its request (D130). */
  admin_workspace_approved: NoProperties;
  /** An invite link opened, before its Discord sign-in (D130). */
  ws_invite_opened: NoProperties;
  /** An invite used: the workspace made; whether the roles were created there rather than picked. */
  ws_invite_completed: { roles_created: boolean };
  /** The alliance's tracker key saved after its test (D124): the state the server answered, never the key. */
  ws_key_saved: { state: TrackerKeyState };
  /**
   * The owner changed one workspace's switch or daily cap on /admin (D126, D134): which one, and whether it
   * is on afterwards (a cap: not 0). Nothing about the workspace: /admin events carry none (issue 452).
   */
  admin_feature_changed: { feature: Feature | `${Allowance}_cap`; on: boolean };
  /** A notification use turned on for this device (D148): one event per use, nothing about the device. */
  ws_push_enabled: { use: PushUse };
  /** A notification use turned off for this device, or the device turned off (one per use it had). */
  ws_push_disabled: { use: PushUse };
  /** A public count opened to the people behind it (the drilldowns): where, what, and the count's bucket. */
  drilldown_opened: {
    surface: PublicDrilldownSurface;
    kind: PublicDrilldownKind;
    count_bucket: CountBucket;
  };
  /** The Opponent card (issue 1030) came on screen with an opponent set, once per page view (issue 1064). */
  ws_opponent_card_viewed: NoProperties;
  /** A KvK plan role's "Add people" sheet closed (issue 1064): whether anyone was added while it was open. */
  ws_kvk_plan_picker_opened: { role_picked: boolean };
  /** Insights → KvK's map used (issue 1064): one of a closed list of actions, once per action per page view. */
  ws_kvk_map_used: { action: KvkMapAction };
  /** One of the KvK debrief's newer cards came on screen, once per page view (issue 1064). */
  ws_debrief_viewed: { card: DebriefCard };
  /** A public view control tapped (issue 1064): which one, never the range, the reading or the page's ids. */
  public_view_changed: { control: PublicViewControl };
}
export type AnalyticsEvent = keyof AnalyticsEvents;

/** Every event above, at run time: events.test.ts checks this list against the type and the tracking plan. */
export const ANALYTICS_EVENTS = [
  "ws_sign_in_completed",
  "ws_first_use_done",
  "ws_first_use_skipped",
  "ws_copy_spreadsheet",
  "ws_filter_used",
  "ws_language_switched",
  "ws_facts_saved",
  "ws_sheet_imported",
  "ws_notice_translated",
  "ws_screenshot_sent",
  "ws_draft_saved",
  "ws_draft_discarded",
  "ws_screenshot_started",
  "ws_screenshot_failed",
  "ws_updates_pasted",
  "ws_text_read",
  "ws_notice_fit",
  "ws_notice_ai_failed",
  "ws_review_requested",
  "ws_review_approved",
  "ws_notice_published",
  "ws_roll_call_marked",
  "ws_thanks_shared",
  "ws_thanks_started",
  "ws_thanks_failed",
  "ws_message_copied",
  "ws_drilldown_opened",
  "ws_board_section_viewed",
  "ws_self_report_sent",
  "ws_caravan_ask_sent",
  "feedback_sent",
  "ws_bot_installed",
  "ws_webhook_set",
  "ws_access_requested",
  "admin_workspace_approved",
  "ws_invite_opened",
  "ws_invite_completed",
  "ws_key_saved",
  "admin_feature_changed",
  "ws_push_enabled",
  "ws_push_disabled",
  "drilldown_opened",
  "ws_opponent_card_viewed",
  "ws_kvk_plan_picker_opened",
  "ws_kvk_map_used",
  "ws_debrief_viewed",
  "public_view_changed",
] as const satisfies readonly AnalyticsEvent[];

/** The URL fragment the sign-in callback adds after a successful sign-in, when analytics is on. */
export const SIGNED_IN_HASH = "#signed-in";

/** The PostHog key when analytics is on: the production deployment, with POSTHOG_KEY set (D77). */
export function analyticsKey(env: {
  VERCEL_ENV?: string | undefined;
  POSTHOG_KEY?: string | undefined;
  [name: string]: unknown;
}): string | undefined {
  return env.VERCEL_ENV === "production" && env.POSTHOG_KEY ? env.POSTHOG_KEY : undefined;
}

let started = false;
let client: PostHog | Promise<PostHog | null> | null = null;

/** Called by app/_ui/PostHogAnalytics.tsx; only the first call loads. A failed load leaves tracking a no-op. */
export function loadAnalytics(load: () => Promise<PostHog>): void {
  if (started) return;
  started = true;
  client = load().then(
    (ph) => (client = ph),
    () => (client = null),
  );
}

export function withPostHog(use: (ph: PostHog) => void): void {
  if (client instanceof Promise) void client.then((ph) => ph && use(ph));
  else if (client) use(client);
}

/**
 * The desk's or the board's person (D115): `id` is the pseudonymous id from lib/analytics/person.ts, the
 * properties only the tier, the slug and the desk language (issue 1064). Again on every page load: nothing is stored on the device. Never on
 * a page load that started on a public page and moved to the desk, whatever the visitor answered: cookieless,
 * a lasting id would undo the mode; after "Allow", the officer would be tied to the id PostHog stores.
 */
export function identify(
  id: string,
  tier: "officer" | "member",
  workspace: string,
  language: AnalyticsLanguage,
): void {
  withPostHog((ph) => {
    // Any page load that started on a public page: cookieless, or one whose visitor said "Allow". There
    // PostHog keeps an id on the device, and an officer's pseudonymous id must never be tied to it.
    if (ph.config.cookieless_mode) return;
    if (ph.get_distinct_id() !== id) ph.identify(id, { tier, workspace, language });
  });
}

/**
 * The super properties that say which alliance an event came from (issue 452), and the desk language the
 * page is in (issue 1064, a closed list).
 */
export const WORKSPACE_PROPERTIES = ["workspace", "alliance", "language"] as const;

/**
 * The desk's or the board's workspace (issue 452): its slug, its alliance's public tag and the page's desk
 * language (issue 1064) ride on every later event of this page load, until sign-out or a page outside it. Never on a page load that started on a public
 * page (as `identify`): its PostHog store may outlive the page load, and a cookieless one stays untouched.
 */
export function registerWorkspace(
  workspace: string,
  alliance: string | null,
  language: AnalyticsLanguage,
): void {
  withPostHog((ph) => {
    if (!ph.config.cookieless_mode) ph.register({ workspace, alliance, language });
  });
}

/** Sign-out: the next events on this page load belong to no one and no workspace (D115, issue 452). */
export function forgetPerson(): void {
  withPostHog((ph) => {
    for (const property of WORKSPACE_PROPERTIES) ph.unregister(property);
    ph.reset();
  });
}

/**
 * A tap on a public view control (issue 1064): the nearest `data-view-control` around the target, counted
 * only when it names one of PUBLIC_VIEW_CONTROLS. A mud reading counts as it opens, not as it closes.
 */
export function trackViewControl(target: EventTarget | null): void {
  const el = (target as Element | null)?.closest?.("[data-view-control]");
  const control = el?.getAttribute("data-view-control");
  if (!control || !(PUBLIC_VIEW_CONTROLS as readonly string[]).includes(control)) return;
  const details = el?.parentElement;
  if (details?.tagName === "DETAILS" && (details as HTMLDetailsElement).open) return;
  track("public_view_changed", { control: control as PublicViewControl });
}

export function track<E extends AnalyticsEvent>(
  event: E,
  ...properties: AnalyticsEvents[E] extends NoProperties ? [] : [AnalyticsEvents[E]]
): void {
  withPostHog((ph) => ph.capture(event, properties[0] ?? {}));
}
