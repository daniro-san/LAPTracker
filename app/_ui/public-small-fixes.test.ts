// Issue 906: the compare page's way back, its table below 640 px, /players' starting list and the day by day's
// compact rows from 640 px.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { en } from "@/lib/copy";
import { textOf } from "@/lib/html.test-helpers";
import type { MemberMover, MoverLists, ProgressReading } from "@/lib/queries";
import type { Coverage } from "@/lib/queries/coverage";
import { progressSteps } from "@/lib/queries/player-progress";

import { StopCompareLink } from "./ComparePicker";
import { CompareCard } from "./EventCompare";
import { makeClock } from "./format";
import { PlayerDays } from "./PlayerDays";
import { PlayerStartList } from "./PlayerStartList";

const clock = makeClock("en", "UTC");
const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);

describe("the compare page (issue 906)", () => {
  it("says Back to the ledger on its way out", () => {
    const out = html(
      createElement(StopCompareLink, { a: 1, b: 2, alliance: undefined, uid: null, copy: en }),
    );
    expect(textOf(out)).toBe("← Back to the ledger");
    expect(out).toContain('href="/events/2"');
  });

  it("is a table below 640 px: a column per event and the difference, a row per figure", () => {
    const out = html(
      createElement(CompareCard, {
        name: "[OGs] Old Grandmas",
        columns: ["Might", "Kills"],
        lines: [
          { key: "a", head: "Oct 24", cells: ["+1", "+2"] },
          { key: "b", head: "Oct 31", cells: ["+3", "+4"] },
          { key: "diff", label: "Oct 31 vs Oct 24", head: "hidden head", cells: ["+2", "+2"] },
        ],
      }),
    );
    const table = out.slice(out.indexOf("<table"), out.indexOf("</table>"));
    const cols = [...table.matchAll(/<th scope="col"[^>]*>(.*?)<\/th>/g)].map((m) =>
      textOf(m[1] ?? ""),
    );
    expect(cols).toEqual(["Oct 24", "Oct 31", "Oct 31 vs Oct 24"]);
    const rows = [...table.matchAll(/<tr[^>]*><th scope="row"[^>]*>(.*?)<\/tr>/g)].map((m) =>
      textOf(`<x>${m[1]}`),
    );
    expect(rows).toEqual(["Might +1 +3 +2", "Kills +2 +4 +2"]);
    expect(table).toContain("sm:hidden");
  });
});

const member = (uid: number, name: string): MemberMover => ({
  uid,
  name,
  unionId: 1,
  tag: "OGs",
  before: null,
  after: null,
});
const movers: MoverLists<MemberMover> = {
  mightGains: [{ row: member(11, "Granny Ada"), rank: 1, delta: 500_000, base: 10_000_000 }],
  mightLosses: [],
  killsGains: [],
};
const event = (phases: string[]) => ({
  id: 7,
  name: "Origin of Chaos",
  manual: true,
  eventAtUtc: new Date("2026-11-28T12:00:00Z"),
  snapshots: phases.map((phase) => ({ phase })),
});

const full: Coverage = { expected: 1, covered: [1], missing: [] };

describe("/players' starting list (issue 906)", () => {
  it("lists the latest event's biggest member changes once it has its End for every alliance, linked to each player and the event", () => {
    const out = html(
      createElement(PlayerStartList, {
        event: event(["before", "after"]),
        movers,
        coverage: full,
        clock,
        copy: en,
      }),
    );
    expect(textOf(out)).toContain(en.search.movers);
    expect(out).toContain('href="/players/11"');
    expect(out).toContain('href="/events/7"');
    const none = (e: string[], coverage: Coverage) =>
      html(createElement(PlayerStartList, { event: event(e), movers, coverage, clock, copy: en }));
    expect(none(["before"], full)).toBe("");
    expect(none(["before", "after"], { expected: 2, covered: [1], missing: [2] })).toBe("");
  });
});

const reading = (at: string, power: number): ProgressReading => ({
  at: new Date(`${at}:00Z`),
  day: at.slice(0, 10),
  event: null,
  unionId: 1,
  tag: "OGs",
  name: "Granny Ada",
  power,
  kills: 10,
  rank: 1,
});

describe("the player's day by day (issue 906)", () => {
  it("from 640 px is compact rows under one Might and Kills head, the labels kept for screen readers", () => {
    const steps = progressSteps([
      reading("2026-11-27T01:30", 100),
      reading("2026-11-28T01:30", 200),
    ]);
    const out = html(
      createElement(PlayerDays, {
        uid: 1,
        steps,
        several: new Set<number>(),
        before: null,
        clock,
        copy: en,
      }),
    );
    const grid = "sm:grid sm:grid-cols-[minmax(0,1.4fr)_repeat(2,minmax(0,1fr))]";
    const head = out.match(
      /<div aria-hidden="true" class="([^"]*)"><span><\/span><span[^>]*>Might<\/span><span[^>]*>Kills<\/span><\/div>/,
    );
    expect(head?.[1]).toContain("hidden");
    expect(head?.[1]).toContain(grid);
    expect(out.match(/<li class="[^"]*"/g)?.every((li) => li.includes(grid))).toBe(true);
    expect(out).toContain("sm:sr-only");
  });
});
