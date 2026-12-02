// Issue 924's lines under an alliance's kills gain and issue 920's might line, on invented readings: the KvK's
// part from its own time with its tracker times, the line that says an alliance has no reading then, how many
// members gained kills, nothing for an unknown gain or while the gains are paused, never a 0 in its place.
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { copy } from "@/lib/copy";
import { textOf } from "@/lib/html.test-helpers";
import { BLUE, BOTH, between, reading, RED, row, slot } from "@/lib/kills.test-helpers";

const mocks = vi.hoisted(() => ({
  paused: false,
  kvk: null as { at: Date; to: Date } | null,
  readings: [] as { kind: string; slotAt: number | null }[],
  asked: [] as string[][],
}));
vi.mock("@/lib/flags", async (original) => ({
  ...(await original<typeof import("@/lib/flags")>()),
  killsGainsPaused: async () => mocks.paused,
}));
vi.mock("@/lib/app-context", () => ({ getAppContext: () => ({ publicCache: {} }) }));
vi.mock("@/lib/page", () => ({ withOwnDb: vi.fn() }));
vi.mock("./kills-range-choice", () => ({ kvkOf: async () => mocks.kvk }));
vi.mock("@/lib/queries/kills", () => ({
  cachedKillsReadings: async () => ({ readings: mocks.readings }),
  cachedEventKills: async (_c: unknown, _l: unknown, _id: number, from: string, to: string) => {
    mocks.asked.push([from, to]);
    return null;
  },
}));

const { killsContextOf, kvkPart, loadKvkGains, withPerMember } = await import("./kills-context");
const { KillsContextLines } = await import("./KillsContext");
const { LocaleProvider } = await import("./LocaleProvider");
const { makeClock } = await import("./format");
const { MightChange } = await import("./Num");

const clock = makeClock("en", "UTC");
const OPEN = new Date(slot(0).replace("Z", ":00Z"));

/** Readings 10:00-style Start (slot -8), the KvK's own time (slot 0) and the End (slot 8): RED is read at
 * every one, BLUE misses the KvK's own time. RED gains 30 in prep and 95 in the KvK; 2 of its 3 gain. */
const M = OPEN.getTime() / 60_000;
const START = reading("start", [
  row(RED, M - 120, { 1: 100, 2: 50, 3: 7 }),
  row(BLUE, M - 120, { 9: 0 }),
]);
const AT_OPEN = reading(slot(0), [row(RED, M + 1, { 1: 130, 2: 50, 3: 7 })]);
const END = reading("end", [
  row(RED, M + 197, { 1: 200, 2: 75, 3: 7 }),
  row(BLUE, M + 197, { 9: 40 }),
]);
const READINGS = [START, AT_OPEN, END];
const whole = between(READINGS, BOTH, "start", "end");
const fromOpen = between(READINGS, BOTH, slot(0), "end");

/** The text as drawn with compact numbers (the exact spelling is hidden by CSS), without spaces. */
const drawn = (node: ReactNode) =>
  textOf(
    renderToStaticMarkup(
      createElement(LocaleProvider, { locale: "en", copy, children: node }),
    ).replace(/<span class="num-f"[^>]*>[^<]*<\/span>/g, ""),
  ).replace(/\s/g, "");
const must = <T>(x: T | null): T => {
  if (x === null) throw new Error("no context");
  return x;
};
const bare = (text: string) => text.replace(/\s/g, "");

beforeEach(() => {
  Object.assign(mocks, { paused: false, kvk: null, readings: [], asked: [] });
});

describe("the lines under a kills gain (issue 924)", () => {
  it("give the KvK's part from its own time with its tracker times, and how many members gained kills", () => {
    const context = killsContextOf(whole, { open: OPEN, result: fromOpen }, RED, clock, copy);
    expect(context).toEqual({
      kvk: { time: "12:00", gain: 95, tracker: "Tracker data: 12:01 to 15:17 server time" },
      turnout: { gainers: 2, counted: 3 },
      late: null,
    });
    expect(drawn(createElement(KillsContextLines, { context: must(context), copy }))).toBe(
      bare(
        "+95 from 12:00, when the KvK opened" +
          "Tracker data: 12:01 to 15:17 server time" +
          "2 of 3 members gained kills",
      ),
    );
    // From 640 px: one sub-line, the turnout before the tracker times.
    const wide = createElement(KillsContextLines, { context: must(context), copy, inline: true });
    expect(drawn(wide)).toBe(
      bare(
        "+95 from 12:00, when the KvK opened · 2 of 3 members gained kills · " +
          "Tracker data: 12:01 to 15:17 server time",
      ),
    );
  });

  it("say an alliance has no reading at the KvK's own time, and give no figure for it", () => {
    expect(kvkPart({ open: OPEN, result: fromOpen }, BLUE, clock, copy)).toEqual({
      time: "12:00",
      gain: null,
      tracker: null,
    });
    // No reading at the KvK's own time at all: every alliance gets the same line.
    expect(kvkPart({ open: OPEN, result: null }, RED, clock, copy)?.gain).toBeNull();
    const context = killsContextOf(whole, { open: OPEN, result: null }, RED, clock, copy);
    expect(drawn(createElement(KillsContextLines, { context: must(context), copy }))).toContain(
      bare("No reading at 12:00, when the KvK opened: total only"),
    );
  });

  it("show nothing while the alliance's gain is unknown, so no line stands in for a 0", () => {
    expect(killsContextOf(null, { open: OPEN, result: fromOpen }, RED, clock, copy)).toBeNull();
    expect(killsContextOf(undefined, undefined, RED, clock, copy)).toBeNull();
  });
});

describe("the ledger row's Per-member kills link (issue 900)", () => {
  it("follows the turnout once the event has an End, and is missing so far or for an unknown gain", () => {
    const context = killsContextOf(whole, undefined, RED, clock, copy);
    const linked = must(withPerMember(context, 7, RED, true));
    expect(linked.perMember).toBe(`/events/7/alliances/${RED}?sort=killsDelta#members`);
    const html = renderToStaticMarkup(
      createElement(LocaleProvider, {
        locale: "en",
        copy,
        children: createElement(KillsContextLines, { context: linked, copy }),
      }),
    );
    expect(textOf(html)).toContain("2 of 3 members gained kills Per-member kills →");
    expect(html).toContain(`href="/events/7/alliances/${RED}?sort=killsDelta#members"`);
    // From 640 px: on the one sub-line, after the turnout.
    const wide = createElement(KillsContextLines, { context: linked, copy, inline: true });
    expect(drawn(wide)).toContain(bare("2 of 3 members gained kills · Per-member kills →"));
    // While the event runs, the alliance page may have no change to sort by.
    expect(withPerMember(context, 7, RED, false)?.perMember).toBeUndefined();
    // An unknown gain (paused gains read as none) has no turnout, so no link stands in for a 0.
    expect(
      withPerMember(killsContextOf(null, undefined, RED, clock, copy), 7, RED, true),
    ).toBeNull();
  });
});

describe("loadKvkGains", () => {
  it("reads nothing while the gains are paused, on another event, or before the KvK opens", async () => {
    mocks.kvk = { at: OPEN, to: new Date(OPEN.getTime() + 4 * 3_600_000) };
    // Paused: nothing, though the KvK has opened.
    mocks.readings = [{ kind: "sample", slotAt: OPEN.getTime() }];
    mocks.paused = true;
    expect(await loadKvkGains(1)).toBeUndefined();
    mocks.paused = false;
    mocks.readings = [{ kind: "before", slotAt: null }];
    expect(await loadKvkGains(2)).toBeUndefined();
    mocks.readings = [{ kind: "sample", slotAt: OPEN.getTime() }];
    mocks.kvk = null;
    expect(await loadKvkGains(3)).toBeUndefined();
    expect(mocks.asked).toEqual([]);
  });

  it("reads the KvK's own time to the End once the KvK has opened", async () => {
    mocks.kvk = { at: OPEN, to: new Date(OPEN.getTime() + 4 * 3_600_000) };
    mocks.readings = [{ kind: "sample", slotAt: OPEN.getTime() }];
    expect(await loadKvkGains(4)).toEqual({ open: OPEN, result: null });
    expect(mocks.asked).toEqual([[slot(0), "end"]]);
  });
});

describe("the might line under a member's kills (issue 920)", () => {
  it("shows the might change in neutral words, and nothing when it is unknown", () => {
    expect(drawn(createElement(MightChange, { n: -5_200_000 }))).toBe("Might−5.20M");
    expect(drawn(createElement(MightChange, { n: null }))).toBe("");
  });
});
