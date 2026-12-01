// "Where the week's kills came from" (issue 919) on invented parts: an unknown part reads "Not known", never 0,
// and the parts are then not added up; nothing is read or shown while the gains are paused.
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { copy } from "@/lib/copy";
import { textOf } from "@/lib/html.test-helpers";
import type { WeekKills } from "@/lib/queries/week-kills";

const mocks = vi.hoisted(() => ({ paused: true, reads: 0 }));
vi.mock("@/lib/flags", async (original) => ({
  ...(await original<typeof import("@/lib/flags")>()),
  killsGainsPaused: async () => mocks.paused,
}));
vi.mock("@/lib/app-context", () => ({ getAppContext: () => ({ env: {} }) }));
vi.mock("./public-reads", () => ({
  sharedRead: async () => {
    mocks.reads++;
    return null;
  },
}));

const { loadWeekKills } = await import("./week-kills");
const { WeekKillsCard } = await import("./WeekKills");
const { LocaleProvider } = await import("./LocaleProvider");
const { makeClock } = await import("./format");

const clock = makeClock("en", "UTC");
const at = (iso: string) => Date.parse(iso);

/** The text as drawn with compact numbers (the exact spelling is hidden by CSS). */
const drawn = (node: ReactNode) =>
  textOf(
    renderToStaticMarkup(
      createElement(LocaleProvider, { locale: "en", copy, children: node }),
    ).replace(/<span class="num-f"[^>]*>[^<]*<\/span>/g, ""),
  );

describe("WeekKillsCard", () => {
  it("says an unknown part is not known, never 0, and does not add the parts up", () => {
    const week: WeekKills = {
      eventId: 1,
      day: "2026-11-28",
      total: null,
      parts: [
        { part: "rest", gain: null, might: null, fromAt: null, toAt: null },
        {
          part: "reset",
          gain: 696_000,
          might: null,
          fromAt: at("2026-11-28T01:31:00Z"),
          toAt: at("2026-11-28T12:01:00Z"),
        },
        { part: "kvk", gain: 0, might: null, fromAt: 1, toAt: 2 },
        { part: "after", gain: null, might: null, fromAt: null, toAt: null },
      ],
    };
    const text = drawn(createElement(WeekKillsCard, { week, clock, copy }));
    expect(text).toContain("Reset night");
    expect(text.replace(/\s/g, "")).toContain("+696K");
    expect(text).toContain("Tracker data: Nov 28, 01:31 to Nov 28, 12:01 server time");
    expect(text.split(copy.weekKills.notKnown)).toHaveLength(3);
    expect(text).toContain(copy.weekKills.noTotal);
    expect(text).not.toContain("add up to");
  });
});

describe("loadWeekKills", () => {
  it("reads and shows nothing while the gains are paused", async () => {
    expect(await loadWeekKills({ uid: 11 })).toBeUndefined();
    expect(mocks.reads).toBe(0);
    mocks.paused = false;
    await loadWeekKills({ uid: 11 });
    expect(mocks.reads).toBe(1);
  });
});
