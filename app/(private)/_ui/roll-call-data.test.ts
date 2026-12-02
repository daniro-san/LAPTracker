// The Roll call list's cards (issue 298): a Raid prep card names the raid it serves, as its page does (issue
// 585, first glance), not the day the roll call was added.
import { describe, expect, it } from "vitest";

import { zonedInstant } from "@/lib/private/calendar-time";
import { WORKSPACE_DICTIONARIES } from "@/lib/private/dictionary";
import type { WeekItem } from "@/lib/private/roll-call-view";

import { earlierSummary, rollCard } from "./roll-call-data";

/** The server's clock, UTC−2. */
const ZONE = "Etc/GMT+2";
const ctx = { t: WORKSPACE_DICTIONARIES.en, language: "en" as const, zone: ZONE };

/** A Raid prep added by hand on Wednesday, Nov 18, for KvK Saturday, Nov 21. */
const item: WeekItem = {
  key: "id:41",
  occasion: { id: 41 },
  kind: "shield",
  variant: null,
  day: "2026-11-18",
  placed: null,
  callId: 41,
  tally: { yes: 72, no: 20, assumed: 0, other: 0, notSet: 6, away: 2 },
  team: null,
};

describe("the Roll call list's cards", () => {
  it("dates a Raid prep added on Wednesday by the KvK Saturday it serves", () => {
    // Opened from the list on KvK Saturday, Nov 21.
    const card = rollCard(item, "wrens", "2026-11-21", ctx);
    expect(card).toMatchObject({
      dayLabel: "KvK Sat, Nov 21 · raid at the reset",
      st: "00:00 ST",
      at: zonedInstant("2026-11-21", 0, ZONE),
      day: "2026-11-21",
    });
  });

  it("says a Raid prep whose KvK Saturday has gone by is Ended, with no time (issue 910)", () => {
    // Read from the Archived list on Wednesday, Nov 25, the week after.
    const card = rollCard(item, "wrens", "2026-11-25", ctx);
    expect(card).toMatchObject({
      dayLabel: "KvK Sat, Nov 21 · raid at the reset",
      st: null,
      at: null,
      day: "2026-11-21",
      ended: true,
    });
    // On the KvK Saturday itself it is not ended: the page and the card say "· Today".
    expect(rollCard(item, "wrens", "2026-11-21", ctx).ended).toBe(false);
  });
});

describe("the Roll call's Earlier this week fold (issue 911)", () => {
  it("counts the folded roll calls that still have members to mark", () => {
    const card = (notSet: number, team: number | null = null) =>
      rollCard({ ...item, tally: { ...item.tally, notSet }, team }, "wrens", "2026-11-25", ctx);
    const t = WORKSPACE_DICTIONARIES.en;
    // Two still to mark; one all marked; a team nobody is on is not to mark.
    expect(earlierSummary([card(6), card(0), card(3), card(5, 0)], t)).toBe(
      "Earlier this week (4) · 2 to mark",
    );
    expect(earlierSummary([card(0)], t)).toBe("Earlier this week (1)");
  });
});
