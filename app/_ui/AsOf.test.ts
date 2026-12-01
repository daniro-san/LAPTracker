// Issue 1034: the public surfaces moved to the shared "as of" line, as the text a reader sees: the event row's
// lead and the public alliance page's head and members. A figure with no tracker time of its own (the ranks
// board's might) shows no time rather than when we read it. The desk's are in app/(private)/_ui/AsOfDesk.test.ts.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { en } from "@/lib/copy";
import { textOf } from "@/lib/html.test-helpers";
import type { AlliancePage } from "@/lib/queries";

import { AllianceMembers, headAsOf } from "./AllianceDossier";
import { AsOf } from "./AsOf";
import { EventLead } from "./EventLead";
import { makeClock } from "./format";

const clock = makeClock("en", "UTC");
const text = (node: Parameters<typeof renderToStaticMarkup>[0]) =>
  textOf(renderToStaticMarkup(node));
const AT = new Date("2026-11-28T14:01:00Z");

const page = (at: Date | null, might: number | null): AlliancePage => ({
  ...{ unionId: 7, tag: "AAA", name: "Alpha", badgeId: null, day: "2026-11-28", at, server: 325 },
  ...{ might, members: 90, capacity: 100, leader: null, roster: [], growth: [] },
});

describe("the shared as-of line on each surface (issue 1034)", () => {
  it("renders nothing without a time", () => {
    expect(renderToStaticMarkup(createElement(AsOf, { text: null }))).toBe("");
  });

  it("gives an event row's lead its time, with the day only off the event's day", () => {
    const lead = (dataAt: Date | null) =>
      text(createElement(EventLead, { eventAt: new Date("2026-11-28T10:00:00Z"), dataAt, clock }));
    expect(lead(AT)).toBe("Sat, Nov 28 14:01 server time");
    expect(lead(new Date("2026-11-29T00:03:00Z"))).toBe("Sat, Nov 28 Nov 29, 00:03 server time");
    expect(lead(null)).toBe("Sat, Nov 28");
  });

  it("gives the public alliance page's might and members the daily read's tracker time", () => {
    expect(headAsOf(page(AT, 3_900_000_000), clock, en)).toBe("As of Nov 28, 14:01 server time");
    // The board's might is shown instead: it has no tracker time, so no line.
    expect(headAsOf(page(AT, null), clock, en)).toBeNull();
    expect(text(createElement(AllianceMembers, { page: page(AT, 1), clock, copy: en }))).toContain(
      "As of Nov 28, 14:01 server time",
    );
  });
});
