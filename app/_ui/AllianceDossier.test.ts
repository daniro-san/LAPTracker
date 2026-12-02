import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { en } from "@/lib/copy";
import { textOf } from "@/lib/html.test-helpers";
import type { AlliancePage } from "@/lib/queries";

import { AllianceMembers, allianceFacts, movesTabLabel } from "./AllianceDossier";
import { rosterOrder } from "./AllianceRoster";
import { DossierHead } from "./DossierHead";
import type { Clock } from "./format";

const clock = { day: () => "Nov 27" } as unknown as Clock;
const page: AlliancePage = {
  unionId: 7,
  tag: "OGs",
  name: "OldGrandmas",
  badgeId: null,
  day: "2026-11-27",
  at: null,
  server: 325,
  might: 3_940_000_000,
  members: 97,
  capacity: 100,
  leader: { uid: 3, name: "Lady", power: 120_000_000 },
  roster: [
    {
      uid: 3,
      name: "Lady",
      rank: 5,
      role: { kind: "leader" },
      power: 120_000_000,
      active: 580,
      dailyHonor: 1000,
      dailyTech: null,
    },
  ],
  growth: [],
};
const board = {
  unionId: 7,
  tag: "OGs",
  name: "OldGrandmas",
  badgeId: null,
  power: 1,
  powerRank: 2,
  kills: null,
  killsRank: null,
  day: "2026-11-27",
};

const head = (p: AlliancePage | null, b: typeof board | null) =>
  textOf(
    renderToStaticMarkup(
      createElement(DossierHead, {
        picture: null,
        title: "[OGs] OldGrandmas",
        facts: allianceFacts(p, b, clock, "en", en),
      }),
    ),
  );

describe("the alliance page's head", () => {
  it("shows server, leader with might, might, members of capacity and server rank", () => {
    const text = head(page, board);
    for (const part of ["Server", "325", "Leader", "Lady", "Might 120M", "97/100", "#2"])
      expect(text).toContain(part);
    expect(text).toContain("Ranks board of Nov 27");
  });

  it("leaves out a fact it does not know, never N/A", () => {
    const text = head({ ...page, server: null, leader: null }, null);
    expect(text).not.toContain("Server");
    expect(text).not.toContain("Leader");
    expect(text).not.toContain("N/A");
  });
});

describe("AllianceMembers", () => {
  it("shows a member's known figures as chips and leaves out the unknown one", () => {
    const html = renderToStaticMarkup(createElement(AllianceMembers, { page, clock, copy: en }));
    // The member's row, after the sort chips and the column labels.
    const text = textOf(html).split("Member Might")[1];
    expect(html).toContain('href="/players/3"');
    expect(text).toContain("Quest points");
    expect(text).toContain("Help coins");
    expect(text).not.toContain("Tech donated");
  });
});

const member = (uid: number, over: Partial<AlliancePage["roster"][number]> = {}) => ({
  ...{ uid, name: `M${uid}`, rank: 1, role: null, power: 1_000_000 * uid },
  ...{ active: null, dailyHonor: null, dailyTech: null },
  ...over,
});

describe("the alliance page's member list (issue 904)", () => {
  it("shows the first 20 members under a labelled might column, then Show all", () => {
    const roster = Array.from({ length: 25 }, (_, i) => member(i + 1));
    const html = renderToStaticMarkup(
      createElement(AllianceMembers, { page: { ...page, roster }, clock, copy: en }),
    );
    expect(html.match(/href="\/players\//g)).toHaveLength(20);
    expect(textOf(html)).toContain("Member Might");
    expect(textOf(html)).toContain("Show all (25)");
  });

  it("sorts by a figure with the unknown ones last either way, never as 0", () => {
    const roster = [
      member(1, { active: 5 }),
      member(2, { active: null }),
      member(3, { active: 0 }),
    ];
    const uids = (desc: boolean) => rosterOrder(roster, "active", desc).map((m) => m.uid);
    expect(uids(true)).toEqual([1, 3, 2]);
    expect(uids(false)).toEqual([3, 1, 2]);
  });
});

describe("the Joins & leaves tab (issue 904)", () => {
  it("names the 7 days' net as out or in, and no count when it is even", () => {
    expect(movesTabLabel(-2, en)).toBe("Joins & leaves (2 net out)");
    expect(movesTabLabel(3, en)).toBe("Joins & leaves (3 net in)");
    expect(movesTabLabel(0, en)).toBe("Joins & leaves");
  });
});
