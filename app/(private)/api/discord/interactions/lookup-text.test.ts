// How `/kills` and `/player` (issue 922) write days, times, missing readings and names, through the signed
// route on PGlite. Invented names only; the server is at UTC−2, so 02:00Z is 00:00 ST.
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { Db } from "@/lib/db";
import { openTestDb } from "@/lib/db.test-helpers";

import { listed, lookupCalls, type Holder } from "./lookup-calls.test-helpers";
import {
  at,
  END,
  NOON,
  ONE,
  seedEvent,
  START,
  TAGS,
  type Member,
  type Reading,
} from "./lookup.test-helpers";

const holder = vi.hoisted((): Holder => ({ ctx: null, after: [] }));
vi.mock("@/lib/app-context", async (original) => ({
  ...(await original<typeof import("@/lib/app-context")>()),
  getAppContext: () => holder.ctx,
}));
vi.mock("@/lib/private/lookup-enabled", () => ({ lookupsEnabled: () => true }));
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  after: (task: () => unknown) => holder.after.push(task),
}));

const { POST } = await import("./route");

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
const { reset, ask, complete } = lookupCalls(POST, holder, () => db);
beforeEach(reset);

const row = (r: Reading, union: number) => r.alliances[union] as Member[];
const ann = (kills: number): Reading["alliances"] => ({ 1: [[10, "Ann", kills, 5]] });

describe("days and typed times (issue 922)", () => {
  /** An event of 15 November, 00:10 ST, whose Start was read at 23:00 ST the day before. */
  const overnight = (samples: string[]) =>
    seedEvent(
      db,
      [
        { phase: "before", time: "2026-11-15T01:00", alliances: ann(0) },
        ...samples.map((time, i): Reading => ({
          phase: "sample",
          time,
          alliances: ann(100 * (i + 1)),
        })),
      ],
      {
        eventAtUtc: at("2026-11-15T02:10"),
        beforeAt: at("2026-11-15T01:00"),
        afterAt: at("2026-11-17T04:00"),
      },
    );

  it("shows the date when every reading is on another day than the heading's", async () => {
    const event = String(await overnight(["2026-11-15T01:30"]));
    const { text } = await ask("kills", { event, from: "start", to: "23:30" });
    expect(text).toContain("November 15, 2026");
    expect(text).toContain("From Start (Sat, Nov 14, 23:00 ST) to Sat, Nov 14, 23:30 ST");
    const player = await ask("player", { name: "Ann" });
    expect(player.text).toContain("**Sat, Nov 14, 23:30 ST**");
    const choices = await complete("kills", { event, from: "" }, "from");
    expect(choices.map((c) => c.name)).toContain("Sat, Nov 14, 23:30 ST");
  });

  it("shows the date on both readings when they are on two days, and takes a time only one day has", async () => {
    const event = String(await overnight(["2026-11-15T01:30", "2026-11-15T02:30"]));
    const { text } = await ask("kills", { event, from: "23:30", to: "00:30" });
    expect(text).toContain("From Sat, Nov 14, 23:30 ST to Sun, Nov 15, 00:30 ST");
    expect(listed(text)).toEqual([["1", "Ann", "+100"]]);
  });

  it("asks for the day when a typed time is on more than one, and takes it with the day", async () => {
    const samples = ["2026-11-15T14:00", "2026-11-16T14:00", "2026-11-16T15:00"];
    const event = String(await overnight(samples));
    const which = await ask("kills", { event, from: "12:00", to: "13:00" });
    expect(which.text).toContain("12:00 is on more than one day of this event.");
    expect(which.text).toContain("2026-11-15 12:00");
    expect(which.button).toBeNull();
    const day = { event, from: "2026-11-15 12:00", to: "2026-11-16 13:00" };
    expect(listed((await ask("kills", day)).text)).toEqual([["1", "Ann", "+200"]]);
    const wrong = await ask("kills", { ...day, to: "2026-11-30 13:00" });
    expect(wrong.text).toContain("They run from");
  });
});

describe("why a reading or a member is missing (issue 922)", () => {
  const ask13 = async (one: Reading["alliances"], alliance?: string) => {
    const id = await seedEvent(db, [START, NOON, { ...ONE, alliances: one }, END]);
    const event = String(id);
    const choices = await complete(
      "kills",
      { event, from: "13", ...(alliance && { alliance }) },
      "from",
    );
    const options = { event, from: "12:00", to: "13:00", ...(alliance && { alliance }) };
    return { text: (await ask("kills", options)).text, choice: choices[0]?.name };
  };

  it("says not read only when the alliance was not read", async () => {
    const { text, choice } = await ask13({ 1: "failed", 2: row(ONE, 2) }, "1");
    expect(text).toContain("\\[OWL\\] Night Owls was not read at 13:00 ST.");
    expect(text).toContain("Used instead: End (14:00 ST), the nearest usable reading.");
    expect(choice).toBe("13:00 ST · not read");
  });

  it("says the data was too old, never not read, when the alliance was read", async () => {
    const { text, choice } = await ask13({ 1: { stale: row(ONE, 1) }, 2: row(ONE, 2) }, "1");
    expect(text).toContain(
      "\\[OWL\\] Night Owls was read at 13:00 ST, but the game’s data was more than 20 minutes old.",
    );
    expect(text).not.toContain("not read");
    expect(choice).toBe("13:00 ST · stale");
  });

  it("says the same for the whole server", async () => {
    const stale = { stale: row(ONE, 1) };
    const { text, choice } = await ask13({ 1: stale, 2: "failed" });
    expect(text).toContain("At 13:00 ST, the game’s data was more than 20 minutes old for every");
    expect(choice).toBe("13:00 ST · stale");
  });

  it("says no alliance was read when none was", async () => {
    const { text } = await ask13({ 1: "failed", 2: "failed" });
    expect(text).toContain("No alliance was read at 13:00 ST.");
  });

  it("says there is no reading at a time that has none", async () => {
    const event = String(await seedEvent(db, [START, NOON, ONE, END]));
    const { text } = await ask("kills", { event, from: "12:10", to: "13:00" });
    expect(text).toContain("There is no reading at 12:10 ST. Used instead: 12:00 ST");
    expect(text).not.toContain("not read");
  });

  it("names an alliance left out of a server answer without saying it was not read", async () => {
    const { text } = await ask13({ 1: { stale: row(ONE, 1) }, 2: row(ONE, 2) });
    expect(text).toContain("Not counted, no usable reading at one of these times: \\[OWL\\].");
  });

  it("counts members with an unknown figure, at a sample too, and says both reasons", async () => {
    const unknown: Reading["alliances"] = {
      1: [
        [10, "Ann", null, 5],
        [11, "Bo", 2_100, 5],
        [13, "Joiner", 9, 5],
      ],
      2: row(ONE, 2),
    };
    const { text } = await ask13(unknown);
    expect(listed(text).map((m) => m[1])).toEqual(["Cy", "Bo"]);
    expect(text).toContain(
      "Not compared: 2 (missing from a reading, or kills unknown in at least one).",
    );
  });

  it("says in /player that there is no reading of the player, and shows unknown kills as —", async () => {
    const without: Reading = { ...NOON, alliances: { 1: [[11, "Bo", 1, 5]] } };
    const unknown: Reading = { ...ONE, alliances: { 1: [[10, "Ann", null, 5]] } };
    await seedEvent(db, [START, without, unknown, END]);
    const { text } = await ask("player", { name: "Ann" });
    expect(text).toContain("12:00 ST · no reading");
    expect(text).not.toContain("not read");
    expect(text).toContain("**13:00 ST** · Kills — ·");
  });

  it("names a stale reading in /player, and why it has no change", async () => {
    const stale: Reading = { ...ONE, alliances: { 1: { stale: row(ONE, 1) } } };
    await seedEvent(db, [START, NOON, stale, END]);
    const { text } = await ask("player", { name: "Ann" });
    expect(text).toContain("**13:00 ST** · Kills 40.3K · Might 3.00M · stale");
    expect(text).toContain("Stale: the game’s data was more than 20 minutes old");
    expect(text).toContain("Kills can come from attacking, defending or reinforcing.");
  });

  it("says when a range covers two windows, and leaves out what changed between them", async () => {
    const reading = (
      phase: Reading["phase"],
      time: string,
      kills: number,
      more: Partial<Reading>,
    ): Reading => ({ phase, time, alliances: ann(kills), ...more });
    const id = await seedEvent(db, [
      reading("before", "12:00", 0, {}),
      reading("after", "12:45", 200, { between: true }),
      reading("before", "15:15", 90_000, { window: 2, between: true }),
      reading("after", "16:00", 90_300, { window: 2 }),
    ]);
    const { text } = await ask("kills", { event: String(id), from: "start", to: "end" });
    expect(listed(text)).toEqual([["1", "Ann", "+500"]]);
    expect(text).toContain("This range covers 2 event windows");
  });

  it("does not take a failed End for an End", async () => {
    const failed: Reading = { ...END, status: "failed", alliances: {} };
    const event = String(await seedEvent(db, [START, NOON, ONE, failed]));
    const { text } = await ask("kills", { event, from: "12:00", to: "13:00" });
    expect(text).toContain("**so far**");
    const choices = await complete("kills", { event, to: "", from: "12:00" }, "to");
    expect(choices.map((c) => c.value)).toEqual(["2026-11-14T15:00Z"]);
    const end = await ask("kills", { event, from: "12:00", to: "end" });
    expect(end.text).toContain("They run from Start (10:00 ST) to 13:00 ST.");
    const player = await ask("player", { name: "Ann" });
    expect(player.text).toContain("**so far**");
    expect(player.text).not.toContain("End (");
  });

  it("takes a partial End for an End", async () => {
    const event = String(await seedEvent(db, [START, NOON, { ...END, status: "partial" }]));
    const { text } = await ask("kills", { event, from: "12:00", to: "end" });
    expect(text).not.toContain("so far");
  });
});

describe("names in either direction (issue 922)", () => {
  const ARABIC = "\u0623\u0646\u0627";

  it("isolates each name and tag, and starts every line left to right", async () => {
    const alliances = (kills: number): Reading["alliances"] => ({
      1: [
        [10, ARABIC, kills, 5],
        [11, `\u2069\u2067${ARABIC} 2`, kills * 2, 5],
      ],
    });
    const id = await seedEvent(db, [
      { ...START, alliances: alliances(0) },
      { ...NOON, alliances: alliances(500) },
      { ...END, alliances: alliances(900) },
    ]);
    const kills = await ask("kills", { event: String(id), from: "start", to: "12:00" });
    expect(kills.raw).toContain(`\u200E\`2\` \u2068${ARABIC}\u2069 \\[\u2068OWL\u2069\\] **+500**`);
    const player = await ask("player", { name: "ID 11" });
    for (const { raw } of [kills, player]) {
      for (const line of raw.split("\n")) if (line) expect(line.startsWith("\u200E")).toBe(true);
      // A name cannot close its own isolate: every isolate opened is closed, and no other mark is left.
      expect(raw.match(/\u2068/g)?.length).toBe(raw.match(/\u2069/g)?.length);
      expect(raw).not.toMatch(/[\u202A-\u202E\u2066\u2067]/);
    }
  });

  it("keeps the longest answer inside Discord's limit, with its link whole", async () => {
    const bad = (i: number) => `${i}${"*_.a".repeat(20)}`;
    const before = { ...TAGS };
    try {
      for (let i = 1; i < 30; i++) TAGS[i] = [`*_*_*_*_*_*_${i}`, bad(i)];
      const alliances = (kills: number, miss: boolean): Reading["alliances"] =>
        Object.fromEntries(
          Array.from({ length: 29 }, (_, i) => [
            i + 1,
            miss && i > 10 ? ("failed" as const) : [[1000 + i, bad(i % 2), kills * (i + 1), 5]],
          ]),
        ) as Reading["alliances"];
      const renamed = Object.fromEntries(
        Array.from({ length: 29 }, (_, i) => [i + 1, [[1000 + i, `new ${bad(i)}`, 1, 5]]]),
      ) as Reading["alliances"];
      const allianceIds = Array.from({ length: 29 }, (_, i) => i + 1);
      const event = { name: bad(1), manual: true, allianceIds };
      const id = await seedEvent(
        db,
        [
          { ...START, alliances: alliances(0, false) },
          { ...NOON, alliances: alliances(1e6, true) },
          { ...END, alliances: alliances(2e6, false) },
        ],
        event,
      );
      await seedEvent(db, [{ ...START, alliances: renamed }], {
        ...event,
        visibility: "history",
        eventAtUtc: at("14:30"),
      });
      const options = { event: String(id), from: "start", to: "12:10" };
      for (const locale of ["en-US", "pt-BR", "fr"]) {
        const { raw } = await ask("kills", options, locale);
        expect(listed(raw.replace(/[\u200E\u2068\u2069]/g, ""))).toHaveLength(10);
        expect(raw.length).toBeLessThanOrEqual(4096);
        expect(raw).toMatch(/\]\(https:[^)]+\)$/);
      }
    } finally {
      // The alliances added above stay: no other test has them.
      Object.assign(TAGS, before);
    }
  });
});
