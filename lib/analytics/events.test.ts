// The custom events' properties are closed lists of words, never a free string or a number: checked by tsc
// (`pnpm typecheck` compiles this file), so a property that could carry a name or typed text fails `pnpm check`.
import type { PostHog } from "posthog-js";
import { describe, expect, expectTypeOf, it, vi } from "vitest";

import { track, type AnalyticsEvent, type AnalyticsEvents } from "./events";
import type { ServerEvents } from "./server";

type PropertyValue = {
  [E in AnalyticsEvent]: AnalyticsEvents[E][keyof AnalyticsEvents[E]];
}[AnalyticsEvent];

describe("custom events (D77)", () => {
  it("take only closed lists of words as property values", () => {
    expectTypeOf<string extends PropertyValue ? true : false>().toEqualTypeOf<false>();
    expectTypeOf<number extends PropertyValue ? true : false>().toEqualTypeOf<false>();
    expectTypeOf<PropertyValue>().toExtend<string | boolean>();
    // Not loaded in tests, so these calls send nothing; tsc checks them.
    track("ws_filter_used", { filter: "who" });
    // @ts-expect-error a free string is not a filter
    track("ws_filter_used", { filter: "Ana" as string });
    // @ts-expect-error no event outside the closed list
    track("ws_member_opened");
    // @ts-expect-error an event without properties takes none
    track("ws_copy_spreadsheet", { name: "Ana" });
    // @ts-expect-error no extra property next to the closed one
    track("ws_language_switched", { language: "fr", text: "Ana" });
    // D115's events: enums only, so no count of members, no name and no value.
    track("ws_review_requested", { scope: "language", to: "team" });
    // @ts-expect-error a reviewer's name is not a target
    track("ws_review_requested", { scope: "notice", to: "Ana" as string });
    // @ts-expect-error no member value rides on a mark
    track("ws_roll_call_marked", { how: "tap", roll_call: "raid_prep", uid: 4242 });
    // @ts-expect-error a mark says Raid prep or other (issue 585), never the roll call's title
    track("ws_roll_call_marked", { how: "tap", roll_call: "Cheese Trap · Lv.3" as string });
    // Issue 486: the key's state and the owner's switch, never the key or the workspace.
    track("ws_key_saved", { state: "ok" });
    // @ts-expect-error the key itself is not a state
    track("ws_key_saved", { state: "lap_0123" as string });
    track("admin_feature_changed", { feature: "ai_cap", on: false });
    // Issue 678: a desk drilldown carries the page, the set's kind and a count bucket, never the count.
    track("ws_drilldown_opened", { surface: "insights", kind: "tenure", count_bucket: "2_4" });
    // @ts-expect-error the exact count is not a bucket
    track("ws_drilldown_opened", { surface: "insights", kind: "zone", count_bucket: 3 });
    const opened = { surface: "insights", kind: "zone", count_bucket: "1" } as const;
    // @ts-expect-error no uid rides on a drilldown
    track("ws_drilldown_opened", { ...opened, uid: 4242 });
    // #691: Raid prep's and the Roll call list's sets, each in its own surface's closed list.
    track("ws_drilldown_opened", { surface: "raid_prep", kind: "remind", count_bucket: "5_9" });
    track("ws_drilldown_opened", { surface: "roll_call", kind: "no", count_bucket: "1" });
    // @ts-expect-error an Insights set never rides on Raid prep's event
    track("ws_drilldown_opened", { surface: "raid_prep", kind: "tenure", count_bucket: "1" });
    // @ts-expect-error a Roll call chip is To mark, ✗ or ✓, never All
    track("ws_drilldown_opened", { surface: "roll_call", kind: "all", count_bucket: "1" });
    // @ts-expect-error no workspace rides on the owner's change
    track("admin_feature_changed", { feature: "notices", on: true, workspace: "ogs" });
    // Issue 1064: the newer features' events, each a closed list; no uid, name, server or range rides on them.
    track("ws_opponent_card_viewed");
    // @ts-expect-error the opponent's server is not a property
    track("ws_opponent_card_viewed", { server: "1024" });
    track("ws_kvk_plan_picker_opened", { role_picked: true });
    // @ts-expect-error who was picked never rides on the picker
    track("ws_kvk_plan_picker_opened", { role_picked: true, uid: 4242 });
    track("ws_kvk_map_used", { action: "follow_member" });
    // @ts-expect-error a followed member's name is not an action
    track("ws_kvk_map_used", { action: "Ana" as string });
    track("ws_debrief_viewed", { card: "mud" });
    // @ts-expect-error a count of the mud is not a card
    track("ws_debrief_viewed", { card: "mud", n: 3 });
    track("public_view_changed", { control: "quick_range" });
    // @ts-expect-error the range's readings never ride on a tap
    track("public_view_changed", { control: "kills_by_time", from: "start" });
  });
});

describe("public view controls (issue 1064)", () => {
  it("count a tap on a known control only, and a mud reading only as it opens", async () => {
    vi.resetModules();
    const events = await import("./events");
    const ph = { capture: vi.fn() };
    events.loadAnalytics(async () => ph as unknown as PostHog);
    await Promise.resolve();
    await Promise.resolve();
    /** A tap inside an element with `data-view-control`, its parent a <details> when `open` is given. */
    const tap = (control: string | null, open?: boolean) => {
      const parentElement = open === undefined ? null : { tagName: "DETAILS", open };
      const el = { getAttribute: () => control, parentElement };
      return { closest: () => (control === null ? null : el) } as unknown as EventTarget;
    };
    events.trackViewControl(tap("quick_range"));
    events.trackViewControl(tap("mud", false));
    events.trackViewControl(tap("mud", true));
    events.trackViewControl(tap("ledger"));
    events.trackViewControl(tap(null));
    events.trackViewControl(null);
    expect(ph.capture.mock.calls).toEqual([
      ["public_view_changed", { control: "quick_range" }],
      ["public_view_changed", { control: "mud" }],
    ]);
  });
});

describe("identify (D115)", () => {
  /** A fresh copy of the module with a loaded stand-in SDK in the given mode. */
  async function loaded(cookieless: "on_reject" | undefined, optedIn = false) {
    vi.resetModules();
    const events = await import("./events");
    const ph = {
      config: { cookieless_mode: cookieless },
      has_opted_in_capturing: () => optedIn,
      get_distinct_id: () => "anon",
      identify: vi.fn(),
    };
    events.loadAnalytics(async () => ph as unknown as PostHog);
    await Promise.resolve();
    await Promise.resolve();
    events.identify("ws_0123", "officer", "ogs", "fr");
    return ph.identify;
  }

  it("names the person on a desk page load, and never on a cookieless one", async () => {
    expect(await loaded(undefined)).toHaveBeenCalledWith("ws_0123", {
      tier: "officer",
      workspace: "ogs",
      language: "fr",
    });
    // A public page load, then a client-side visit to the desk: never, whether or not the visitor allowed.
    expect(await loaded("on_reject")).not.toHaveBeenCalled();
    expect(await loaded("on_reject", true)).not.toHaveBeenCalled();
  });
});

describe("the workspace on every event (issue 452)", () => {
  it("is registered with the desk language on a desk page load, never on one that started on a public page, and sign-out clears it", async () => {
    const loaded = async (cookieless: "on_reject" | undefined) => {
      vi.resetModules();
      const events = await import("./events");
      const props = new Map<string, unknown>();
      const ph = {
        config: { cookieless_mode: cookieless },
        register: (p: Record<string, unknown>) => {
          for (const [k, v] of Object.entries(p)) props.set(k, v);
        },
        unregister: (name: string) => props.delete(name),
        // posthog-js's reset clears them too; this stand-in does not, so the test sees sign-out's own step.
        reset: vi.fn(),
      };
      events.loadAnalytics(async () => ph as unknown as PostHog);
      await Promise.resolve();
      await Promise.resolve();
      events.registerWorkspace("ogs", "OGs", "pt-BR");
      return { events, props: () => Object.fromEntries(props), ph };
    };
    const desk = await loaded(undefined);
    expect(desk.props()).toEqual({ workspace: "ogs", alliance: "OGs", language: "pt-BR" });
    desk.events.forgetPerson();
    expect(desk.props()).toEqual({});
    expect(desk.ph.reset).toHaveBeenCalled();
    expect((await loaded("on_reject")).props()).toEqual({});
  });
});

// The events `lib/analytics/server.ts` sends; the last test checks with tsc that this is all of them.
const SERVER_EVENTS = [
  "$exception",
  "$ai_generation",
  "discord_command_used",
  "ws_sign_in_started",
  "ws_sign_in_failed",
  "ws_invite_failed",
  "ws_action",
  "alliance_link_opened",
  "ws_share_target_started",
  "ws_share_target_failed",
] as const;

describe("the tracking plan (D115)", () => {
  it("lists `workspace` and `alliance` on every ws_* event (issue 452)", async () => {
    const { readFileSync } = await import("node:fs");
    const { ANALYTICS_EVENTS } = await import("./events");
    const plan = readFileSync("docs/analytics/tracking-plan.md", "utf8");
    // The event tables' rows: every row that names a ws_* event lists both properties.
    const rows = plan.split("\n").filter((line) => line.startsWith("|"));
    for (const name of [...ANALYTICS_EVENTS, "ws_action"]) {
      const naming = rows.filter((row) => row.includes(`\`${name}\``));
      expect(naming, name).not.toEqual([]);
      for (const row of naming) expect(row, name).toMatch(/`workspace`.*`alliance`/);
    }
  });

  it("lists every browser event, every server event and every desk feature and action", async () => {
    const { readFileSync } = await import("node:fs");
    const { DESK_ACTIONS, DESK_FEATURES } = await import("./server");
    const { ANALYTICS_EVENTS } = await import("./events");
    const plan = readFileSync("docs/analytics/tracking-plan.md", "utf8");
    const named = [...ANALYTICS_EVENTS, ...SERVER_EVENTS, ...DESK_FEATURES, ...DESK_ACTIONS];
    expect(named.filter((name) => !plan.includes(`\`${name}\``))).toEqual([]);
    // Every event the type allows is in the run-time list, so the check above covers them all.
    expectTypeOf<AnalyticsEvent>().toEqualTypeOf<(typeof ANALYTICS_EVENTS)[number]>();
  });

  it("names in its Event columns no event that is gone from the code's event lists", async () => {
    const { readFileSync } = await import("node:fs");
    const { ANALYTICS_EVENTS } = await import("./events");
    const plan = readFileSync("docs/analytics/tracking-plan.md", "utf8");
    // posthog-js's own names, which the code does not send itself (`$cookieless_mode` is a property).
    const sent = new Set<string>([
      ...ANALYTICS_EVENTS,
      ...SERVER_EVENTS,
      "$pageview",
      "$opt_in",
      "$cookieless_mode",
    ]);
    // In every table whose header has an "Event" column, the backticked names in that column, by heading.
    const bySection = new Map<string, string[]>();
    let section = "";
    let column = -1;
    for (const line of plan.split("\n")) {
      if (line.startsWith("#")) section = line.replace(/^#+\s*/, "");
      if (!line.startsWith("|")) {
        column = -1;
        continue;
      }
      const cells = line.split("|").map((cell) => cell.trim());
      if (column < 0) column = cells.indexOf("Event");
      else
        for (const m of (cells[column] ?? "").matchAll(/`([^`]+)`/g))
          bySection.set(section, [...(bySection.get(section) ?? []), m[1] ?? ""]);
    }
    // One known event per section with an Event table, so a renamed header or a broken table fails here.
    const anchors: Record<string, string> = {
      "The analytics question (public pages)": "$opt_in",
      "Desk outcomes (browser)": "ws_text_read",
      "A new alliance's way in (D130, issue 453)": "ws_invite_opened",
      "Members' board": "ws_board_section_viewed",
      "Server-side signals": "ws_action",
      "Public page controls (issue 1064)": "public_view_changed",
      "Desk features in use (issue 1064)": "ws_kvk_map_used",
    };
    for (const [heading, anchor] of Object.entries(anchors))
      expect(bySection.get(heading) ?? [], heading).toContain(anchor);
    expect([...bySection.values()].flat().filter((name) => !sent.has(name))).toEqual([]);
    expectTypeOf<(typeof SERVER_EVENTS)[number]>().toEqualTypeOf<keyof ServerEvents>();
  });
});
