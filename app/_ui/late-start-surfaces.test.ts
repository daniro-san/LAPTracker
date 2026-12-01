// Issue 1123: the late-Start line (lib/late-start.ts) on the surfaces issue 960 left out, on invented times. The
// server is UTC−2: a KvK opens at 12:00 ST (14:00 UTC); Origin of the Curse's window 2 fights from 12:30 ST
// (14:30 UTC). Event vs event, the KvK matchup, a Kills by time range from the Start, the Discord message with
// its picture, and the link card.
import { createElement } from "react";
import { prerender } from "react-dom/static";
import { describe, expect, it, vi } from "vitest";

import { copy } from "@/lib/copy";
import { discordCopy } from "@/lib/copy-discord";
import { discordClock } from "@/lib/discord-format";
import { textOf } from "@/lib/html.test-helpers";
import type { AllianceComparison, EventComparison, RangeRead } from "@/lib/queries";

const ZONE = "Etc/GMT+2";
const at = (day: string, hhmm: string) => new Date(`${day}T${hhmm}:00Z`);
const KVK = { id: 1, eventAtUtc: at("2026-11-21", "14:00"), manual: false };
const ORIGIN = { id: 2, eventAtUtc: at("2026-12-05", "02:10"), manual: false };

vi.mock("@/lib/app-context", () => ({ getAppContext: () => ({ env: { SERVER_TZ: ZONE } }) }));
vi.mock("@/lib/page", () => ({ withOwnDb: vi.fn() }));
vi.mock("./public-reads", () => ({ sharedEvents: async () => [KVK, ORIGIN] }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
  headers: async () => new Headers(),
}));

const { AllianceCompareCard } = await import("./EventCompare");
const { matchupLateLines } = await import("./Matchup");
const { lateStartNotes } = await import("./kills-context");
const { allianceCard } = await import("./link-card-facts");
const { LocaleProvider } = await import("./LocaleProvider");
const { makeClock } = await import("./format");
const { lateLines } = await import("@/lib/run-notify");

const clock = makeClock("en", ZONE);
const KVK_LATE =
  "The event began at 12:00; its Start data is from 12:21 server time, 21 min later. Kills from before then are not counted.";

describe("the late-Start line on more surfaces (issue 1123)", () => {
  it("Event vs event says it under the card for the event whose Start was late", async () => {
    const side = (startAt: Date) => ({
      ...{ change: null, opening: { power: null, kills: null }, reference: null },
      ...{ members: { change: null, left: null }, rank: { n: null, move: null } },
      ...{ before: null, after: null, startAt },
    });
    const r: AllianceComparison = {
      ...{ unionId: 7, tag: "INV", name: "Invented", badgeId: null, between: null },
      a: side(at("2026-11-21", "13:58")),
      b: side(at("2026-11-21", "14:21")),
    };
    const event = (e: typeof KVK) => ({ ...e, name: "", snapshots: [] });
    const data = { a: event(ORIGIN), b: event(KVK), alliances: [r] } as unknown as EventComparison;
    const card = createElement(AllianceCompareCard, {
      ...{ r, data, later: { a: [], b: [] }, linked: false, clock, copy },
    });
    const page = await prerender(
      createElement(LocaleProvider, { locale: "en", copy, children: card }),
    );
    const text = textOf(await new Response(page.prelude).text());
    expect(text).toContain(`Nov 21 : ${KVK_LATE}`);
    expect(text.match(/Start data is from/g)).toHaveLength(1);
  });

  it("the KvK matchup says it for the side whose latest Start tracker time is after 12:00", () => {
    const side = (to: string) => ({
      at: [+at("2026-11-21", "13:55"), +at("2026-11-21", to)] as const,
    });
    expect(
      matchupLateLines(
        [
          { server: 101, side: side("13:59") },
          { server: 326, side: side("14:21") },
        ],
        KVK,
        clock,
        copy,
      ),
    ).toEqual([`Server 326: ${KVK_LATE}`]);
  });

  it("a Kills by time range from window 2's Start says it; a range from a sample does not", async () => {
    const from = (kind: "before" | "sample") =>
      ({
        kind,
        window: 2,
        tracker: [+at("2026-12-05", "14:40"), +at("2026-12-05", "14:47")],
      }) as unknown as RangeRead;
    expect(await lateStartNotes(ORIGIN.id, from("before"), clock, copy)).toEqual([
      {
        text: "Window 2 began at 12:30; its Start data is from 12:47 server time, 17 min later. Kills from before then are not counted.",
      },
    ]);
    expect(await lateStartNotes(ORIGIN.id, from("sample"), clock, copy)).toEqual([]);
  });

  it("the Discord message and its picture say it for window 2, at its alliances' latest Start", () => {
    const rows = (...times: string[]) => ({
      id: 1,
      alliances: times.map((t) => ({ sourceUpdatedAt: at("2026-12-05", t) })),
    });
    const detail = {
      snapshots: [{ phase: "before", alliances: rows("02:05").alliances }],
      between: [rows("02:50"), rows("14:20", "14:47")],
    } as unknown as Parameters<typeof lateLines>[0];
    const lines = lateLines(
      detail,
      ORIGIN as Parameters<typeof lateLines>[1],
      discordClock(ZONE),
      ZONE,
    );
    expect(lines.message).toEqual([
      "Window 2 began at 12:30; its Start data is from 12:47 server time, 17 min later. Kills from before then are not counted.",
    ]);
    expect(lines.image).toEqual(["Window 2 Start data 17 min late"]);
  });

  it("the link card puts the short line under a kills change", () => {
    const metrics = [
      { label: copy.ledger.might, value: 5e9, delta: 1e6 },
      { label: copy.ledger.kills, value: 4e6, delta: 2e5 },
    ] as Parameters<typeof allianceCard>[0]["metrics"];
    const card = allianceCard(
      { tag: "INV", name: "Invented", metrics, rank: 3 },
      null,
      copy,
      "en",
      false,
      discordCopy.image.lateStart.replace("{minutes}", "21"),
    );
    expect(card.figures.find((f) => f.label === copy.ledger.kills)?.only).toBe(
      "Start data 21 min late",
    );
    expect(card.figures.find((f) => f.label === copy.ledger.might)?.only).toBeUndefined();
  });
});
