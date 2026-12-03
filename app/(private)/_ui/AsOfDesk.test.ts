// Issue 1034: the desk surfaces moved to the shared "as of" line, as the text an officer sees: the Opponent
// card, whose ranks-board figures have no tracker time of their own and so show none, the debrief's and Me's
// tracker line, and the map's place time. Invented numbers.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { textOf } from "@/lib/html.test-helpers";
import { deskTimeWords } from "@/lib/private/as-of";
import { WORKSPACE_DICTIONARIES } from "@/lib/private/dictionary";
import type { OpponentView } from "@/lib/private/kvk-opponent";
import { trackerLine } from "@/lib/private/last-kvks";
import { trackerTime } from "@/lib/tracker-time";

import { KvkOpponent } from "./KvkOpponent";
import { MembersSource } from "./MembersSource";
import { RecruitEvents } from "./RecruitEvents";

const t = WORKSPACE_DICTIONARIES.en;
const AT = new Date("2026-11-28T14:01:00Z");
const NBSP = String.fromCharCode(160);
const card = (ours: OpponentView["ours"], on?: Date) =>
  textOf(
    renderToStaticMarkup(
      createElement(KvkOpponent, {
        view: { server: 324, board: { top: [{ tag: "ZED", power: 12e9 }] }, ours, results: [] },
        ...(on && { on }),
        t,
        language: "en",
        serverZone: "UTC",
      }),
    ),
  ).replaceAll(NBSP, " ");

describe("the shared as-of line on the desk (issue 1034)", () => {
  it("gives the Opponent card our might's tracker time, and no time for a board row or the board", () => {
    const daily = card({ power: 8_200_000_000, at: AT });
    expect(daily).toContain("Their top alliances on their ranks board:");
    expect(daily).toContain("Our might: 8.20B As of Nov 28, 14:01 ST");
    const board = card({ power: 8_000_000_000, at: null });
    expect(board).toContain("Our might: 8.00B Might from");
    expect(board).not.toMatch(/As of|, read/);
  });

  it("names the KvK's day in the Opponent heading on Home, which shows it from the day before (issue 1186)", () => {
    expect(card(null, AT)).toMatch(/^Opponent · KvK Sat, Nov 28 Server 324/);
    expect(card(null)).toMatch(/^Opponent Server 324/);
  });

  it("gives the debrief and the member's last KvK the Start and End tracker times, or nothing", () => {
    const [from, to] = [Date.parse("2026-11-28T11:59:00Z"), Date.parse("2026-11-28T16:05:00Z")];
    expect(trackerLine({ from, to }, t, "en", "UTC")).toBe("Tracker data: 11:59 to 16:05 ST");
    expect(trackerLine(null, t, "en", "UTC")).toBeNull();
  });

  it("writes a map place's time with its day and ST", () => {
    expect(trackerTime(AT, deskTimeWords("pt-BR", "UTC"))?.replaceAll(NBSP, " ")).toBe(
      "28 de nov., 14:01 ST",
    );
  });

  it("gives the Members tab its newest read's tracker time, and no line without one", () => {
    const source = (asOf: string | null) =>
      textOf(
        renderToStaticMarkup(
          createElement(MembersSource, {
            t,
            early: false,
            readAt: "Mon 16 Nov 14:07",
            asOf,
            readHour: "23:30",
          }),
        ),
      );
    expect(source("As of Nov 28, 14:01 ST")).toContain("As of Nov 28, 14:01 ST");
    expect(source(null)).not.toMatch(/As of|Last update|14:07/);
  });

  it("gives a recruit check's event card its tracker times, and none when they are unknown", () => {
    const [from, to] = [Date.parse("2026-11-28T11:59:00Z"), Date.parse("2026-11-28T16:05:00Z")];
    const event = (tracker: { from: number; to: number } | null) => ({
      ...{ id: 1, name: "KvK", at: AT, seen: true, alliance: null, startAlliance: null },
      ...{ kills: 5, why: null, might: 1, tracker, turnout: null },
    });
    const card = (tracker: { from: number; to: number } | null) =>
      textOf(
        renderToStaticMarkup(
          createElement(RecruitEvents, {
            recent: { events: [event(tracker)], seen: 1, known: 1, gained: 1, paused: false },
            uid: 9,
            playerPage: false,
            f: { t, language: "en", zone: "UTC" },
          }),
        ),
      );
    expect(card({ from, to })).toContain("Tracker data: 11:59 to 16:05 ST");
    expect(card(null)).not.toContain("Tracker data");
  });
});
