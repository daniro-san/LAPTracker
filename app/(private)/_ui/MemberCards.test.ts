// The officer's member card (issue 549): the Overview's day bars sit inside ph-no-capture, posthog-js's
// block class, so session replay never records a bar height or a daily number. Invented values.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { WORKSPACE_DICTIONARIES } from "@/lib/private/dictionary";
import { cardData, cardFormats, type CardExtras } from "@/lib/private/member-card";
import type { MemberRow } from "@/lib/private/members";

import { MemberCard, type EditorContext } from "./MemberCards";
import { History } from "./MemberCardTabs";

const m: MemberRow = {
  uid: 7,
  name: "Marigold",
  rank: "R3",
  rankCode: 103,
  might: 61_234_567,
  kills: null,
  sanctuary: 29,
  activity: 4321,
  noQuestsOn: null,
  noDonationsOn: null,
  honor: 777,
  donations: [6543, "later", "later", "later", "later", "later", "later"],
  weekTotal: 6543,
  joinedAt: null,
  lastOnlineAt: null,
  mapX: null,
  mapY: null,
  duel: {},
  seenSince: "2026-11-02",
  isNew: false,
  settling: false,
  reasons: [],
  missing: [],
  missingDays: 0,
  facts: {},
  officerStatus: null,
  awayUntil: null,
  early: false,
};

const DAYS = ["2026-11-14", "2026-11-15", "2026-11-16", "2026-11-17", "2026-11-18", "2026-11-19"];

describe("the officer's member card in session replay (issue 549)", () => {
  it("keeps every day bar and daily number inside ph-no-capture", () => {
    const extras = {
      followUps: [],
      previous: {},
      thisWeek: {},
      origin: [],
      history: [],
      days: {
        days: [...DAYS, "2026-11-20"],
        rows: {
          quests: [120, 345, null, "none", 210, 99, 4321],
          coins: [1000, 800, null, 600, 400, 200, 777],
          donations: [5150, null, 4000, 3000, 2000, 1000, 6543],
        },
        might: null,
      },
    } satisfies CardExtras;
    const f = cardFormats("en", "Etc/GMT+2", new Date("2026-11-20T12:00:00Z"));
    const card = cardData(m, WORKSPACE_DICTIONARIES.en, f, { duel: false }, extras);
    const html = renderToStaticMarkup(
      createElement(MemberCard, {
        card,
        editor: { slug: "ws" } as EditorContext,
        zoneNow: null,
        mode: null,
        onEditorClose: () => {},
      }),
    );
    const [outside, blocked = ""] = html.split('<div class="ph-no-capture">');
    expect(blocked).toContain("height:");
    expect(blocked).toContain(">345<");
    expect(blocked).toContain(">777<");
    expect(outside).not.toContain("height:");
  });
});

describe("the member card's header and History (issue 516)", () => {
  const f = cardFormats("en", "Etc/GMT+2", new Date("2026-11-20T12:00:00Z"));
  const t = WORKSPACE_DICTIONARIES.en;

  it("puts the photo beside the rank, the status and the stat strip, above the tabs", () => {
    const card = cardData({ ...m, officerStatus: "help" }, t, f, { duel: false });
    const html = renderToStaticMarkup(
      createElement(MemberCard, {
        card,
        editor: { slug: "ws" } as EditorContext,
        zoneNow: null,
        mode: null,
        onEditorClose: () => {},
        picture: createElement("i", { id: "photo" }),
      }),
    );
    // The photo and the column beside it share one row; the column holds rank, status and the strip.
    const row = html.slice(0, html.indexOf('role="tablist"'));
    const at = ['<i id="photo">', ">R3<", ">Needs help<", ">Might 61.2M<"].map((s) =>
      row.indexOf(s),
    );
    expect(at.every((i) => i >= 0)).toBe(true);
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect(row).toMatch(
      /^<div class="px-3 pb-3"><div class="flex items-start gap-3"><i id="photo">/,
    );
  });

  it("shows the thanks first and keeps the roll call marks out of session replay", () => {
    const card = cardData(
      m,
      t,
      f,
      { duel: false },
      {
        ...{ previous: {}, thisWeek: {}, days: null, origin: [], history: [] },
        followUps: [{ id: 1, line: "Talked Mon 16 Nov · Ana" }],
      },
    );
    card.history = {
      thanks: { head: "Thanks shared", lines: ["Week of Mon, Nov 16 · Discord"] },
      rollCalls: {
        head: "Roll calls, last 8 weeks",
        lines: ["Sat, Nov 14 · Undead Siege: Took part"],
      },
    };
    const html = renderToStaticMarkup(createElement(History, { card, slug: "ws" }));
    const order = ["Thanks shared", "Talked Mon 16 Nov", "Roll calls, last 8 weeks"].map((s) =>
      html.indexOf(s),
    );
    expect(order.every((i) => i >= 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(html).toMatch(/<section class="mt-3 ph-no-capture"><h3[^>]*>Roll calls, last 8 weeks/);
    expect(html).not.toContain(t["card.history.none"]);
  });
});
