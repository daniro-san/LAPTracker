// Who an answer is about (issue 922): players who share a name now or did before, names and alliances as they
// were at the event, and the name completion, through the signed route on PGlite. Invented names only.
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { Db } from "@/lib/db";
import { openTestDb } from "@/lib/db.test-helpers";
import { findPlayers } from "@/lib/private/lookup-options";

import { listed, lookupCalls, type Holder } from "./lookup-calls.test-helpers";
import {
  at,
  END,
  hideEvent,
  NOON,
  ONE,
  seedEvent,
  seedReading,
  START,
  TAGS,
  type Reading,
} from "./lookup.test-helpers";

const holder = vi.hoisted((): Holder => ({ ctx: null, after: [] }));
// The pause (D173 point 8) as the test sets it; the flags are not read from PostHog here.
vi.mock("@/lib/flags", async (original) => ({
  ...(await original<typeof import("@/lib/flags")>()),
  isOn: async () => false,
  killsGainsPaused: async () => holder.paused === true,
}));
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

const NOON_KEY = "2026-11-14T14:00Z";

/** The old event, where uid 10 of OWL is Ann; then a newer one, where uid 10 of FOX is Anna and uid 99 is Ann. */
async function renamed() {
  const old = await seedEvent(db, [START, NOON, ONE, END], {
    name: "Old",
    manual: true,
    visibility: "history",
  });
  const alliances: Reading["alliances"] = {
    1: [[99, "Ann", 100, 5]],
    2: [[10, "Anna", 50_000, 5]],
  };
  const newest = await seedEvent(
    db,
    [START, NOON, END].map((r) => ({ ...r, alliances })),
    { name: "New", manual: true, visibility: "history", eventAtUtc: at("14:30") },
  );
  return { old, newest };
}

describe("players with the same name (issue 922)", () => {
  it("always shows the player's ID in /player", async () => {
    await seedEvent(db, [START, NOON, END]);
    const { text } = await ask("player", { name: "Ann" });
    expect(text.split("\n")[0]).toContain("**Ann \\[OWL\\]** · ID 10");
  });

  it("shows the ID in /kills only where a name is shared, also with a player who is not listed", async () => {
    const alliances = (kills: number): Reading["alliances"] => ({
      1: [
        [10, "Ann", kills, 5],
        [11, "ann", 0, 5],
        [12, "Bo", kills, 5],
      ],
    });
    // One alliance on the event's list, so the server's range can be compared (D173 point 3).
    const id = await seedEvent(
      db,
      [
        { ...START, alliances: alliances(0) },
        { ...NOON, alliances: alliances(500) },
      ],
      { allianceIds: [1] },
    );
    const { text } = await ask("kills", { event: String(id), from: "start", to: NOON_KEY });
    expect(text).toContain("Ann \\[OWL\\] · ID 10 **+500**");
    expect(text).toContain("Bo \\[OWL\\] **+500**");
    expect(listed(text)).toHaveLength(2);
  });

  it("asks which player when a typed name was ever more than one player's, and takes the ID", async () => {
    const { old } = await renamed();
    const { text, button } = await ask("player", { name: "ann" });
    expect(text).toContain("More than one player has had this name.");
    expect(text).toContain("Ann \\[OWL\\] · ID 99");
    expect(text).toContain("Anna \\[FOX\\] · ID 10 · was Ann");
    expect(button).toBeNull();
    for (const name of ["ID 10", "id:10", "10"]) {
      const picked = await ask("player", { name, event: String(old) }).then((a) => a.text);
      expect(picked).toMatch(/· ID 10|no 15-minute readings/);
      expect(picked).not.toContain("More than one");
    }
  });

  it("asks when what was typed is one player's ID and another's name", async () => {
    const alliances: Reading["alliances"] = {
      1: [
        [10, "Ann", 1, 5],
        [11, "10", 1, 5],
      ],
    };
    await seedEvent(
      db,
      [START, NOON].map((r) => ({ ...r, alliances })),
    );
    const { text } = await ask("player", { name: "10" });
    expect(text).toContain("More than one player");
    expect(text).toContain("Ann \\[OWL\\] · ID 10");
    expect(text).toContain("10 \\[OWL\\] · ID 11");
    expect((await ask("player", { name: "ID 10" })).text).toContain("**Ann \\[OWL\\]** · ID 10");
  });

  it("never picks one player by name when the list may be missing others", () => {
    const players = [{ uid: 10, name: "Ann", tag: null, at: at("14:00"), end: true, earlier: [] }];
    expect(findPlayers({ players, complete: true }, "Ann")).toEqual({ uids: [10], ask: false });
    expect(findPlayers({ players, complete: false }, "Ann")).toEqual({ uids: [10], ask: true });
    expect(findPlayers({ players, complete: false }, "ID 10")).toEqual({ uids: [10], ask: false });
  });
});

describe("names as they were (issue 922)", () => {
  const sampledOld = { visibility: "history" as const };

  it("heads /player with the name and alliance at that event, and says the newest name", async () => {
    const old = await seedEvent(db, [START, NOON, ONE, END], {
      name: "Old",
      manual: true,
      ...sampledOld,
    });
    const alliances: Reading["alliances"] = { 2: [[10, "Anna", 50_000, 5]] };
    const now = await seedEvent(
      db,
      [START, NOON, END].map((r) => ({ ...r, alliances })),
      { name: "New", manual: true, ...sampledOld, eventAtUtc: at("14:30") },
    );
    // Only one player was ever Ann, so her earlier name finds her.
    const then = await ask("player", { name: "Ann", event: String(old) });
    expect(then.text).toContain("**Ann \\[OWL\\]** · ID 10");
    expect(then.text).toContain("Newest name: Anna.");
    const today = await ask("player", { name: "Anna", event: String(now) });
    expect(today.text).toContain("**Anna \\[FOX\\]** · ID 10");
    expect(today.text).not.toContain("Newest name");
  });

  it("says in /kills that a name has changed since, with the ID, and only for an older event", async () => {
    const { old, newest } = await renamed();
    const range = { from: "start", to: NOON_KEY };
    const then = await ask("kills", { event: String(old), ...range });
    expect(then.text).toContain("Ann \\[OWL\\] · ID 10 · now Anna **+500**");
    expect(then.text).toContain("Cy \\[FOX\\] **+400**");
    const today = await ask("kills", { event: String(newest), ...range });
    expect(today.text).not.toContain("· now ");
  });

  it("does not call an older name the newest when a sample already has a new one", async () => {
    const alliances: Reading["alliances"] = { 1: [[10, "Anna", 9_000, 5]] };
    const id = await seedEvent(db, [START, { ...NOON, alliances }]);
    const options = { event: String(id), from: "start", to: NOON_KEY, alliance: "1" };
    const { text } = await ask("kills", options);
    expect(text).toContain("Anna **+8.00K**");
    expect(text).not.toContain("· now ");
  });
});

describe("name completion (issue 922)", () => {
  it("offers no player seen only in an End that has not finished, as the player page", async () => {
    const running: Reading = { ...END, status: "running", alliances: { 1: [[30, "Zed", 1, 5]] } };
    await seedEvent(db, [START, NOON, running]);
    expect(await complete("player", { name: "Ze" }, "name")).toEqual([]);
    expect((await ask("player", { name: "30" })).text).toContain("No player with this name");
  });

  it("offers each player once under their newest name, says which earlier name matched, and sends the ID", async () => {
    await seedEvent(db, [START, NOON, END], {
      name: "Old",
      manual: true,
      visibility: "history",
    });
    const alliances: Reading["alliances"] = { 2: [[10, "Zoe", 50_000, 5]] };
    await seedEvent(
      db,
      [START, NOON, END].map((r) => ({ ...r, alliances })),
      { name: "New", manual: true, visibility: "history", eventAtUtc: at("14:30") },
    );
    const choice = { value: "ID 10" };
    expect(await complete("player", { name: "Ann" }, "name")).toEqual([
      { ...choice, name: "Zoe [FOX] · ID 10 · was Ann" },
    ]);
    expect(await complete("player", { name: "zo" }, "name")).toEqual([
      { ...choice, name: "Zoe [FOX] · ID 10" },
    ]);
  });

  it("keeps every choice within Discord's 100 characters", async () => {
    const uid = 999_999_999_999_999;
    const named = (name: string): Reading["alliances"] => ({ 1: [[uid, name.repeat(20), 1, 5]] });
    const tags = TAGS[1] ?? ["", ""];
    TAGS[1] = ["LONGTAG".repeat(4), "Long alliance ".repeat(9)];
    try {
      const event = {
        manual: true,
        visibility: "history" as const,
        name: "Long title ".repeat(15),
      };
      await seedEvent(db, [{ ...START, alliances: named("Old name ") }], event);
      const newer = { ...event, eventAtUtc: at("14:30") };
      const id = await seedEvent(db, [{ ...START, alliances: named("New name ") }], newer);
      const choices = [
        ...(await complete("player", { name: "Old name" }, "name", "fr")),
        ...(await complete("kills", { event: "Long" }, "event", "fr")),
        ...(await complete("kills", { event: String(id), alliance: "" }, "alliance", "fr")),
      ];
      // One player, both events, and the one alliance read in them.
      expect(choices).toHaveLength(4);
      expect(choices[0]?.name).toContain("ID 999999999999999 · avant Old name");
      for (const c of choices) expect(c.length).toBeLessThanOrEqual(100);
    } finally {
      TAGS[1] = tags;
    }
  });

  it("waits for two characters, but finds a one-character name and an ID at once", async () => {
    const alliances: Reading["alliances"] = {
      1: [
        [10, "Ann", 1, 5],
        [7, "王", 1, 5],
      ],
    };
    await seedEvent(db, [{ ...START, alliances }]);
    for (const name of ["", "A", "a"])
      expect(await complete("player", { name }, "name")).toEqual([]);
    const names = async (name: string) =>
      (await complete("player", { name }, "name")).map((c) => c.name);
    expect(await names("An")).toEqual(["Ann [OWL] · ID 10"]);
    expect(await names("王")).toEqual(["王 [OWL] · ID 7"]);
    expect(await names("7")).toEqual(["王 [OWL] · ID 7"]);
    expect(await names("ID 10")).toEqual(["Ann [OWL] · ID 10"]);
  });

  it("reads the list again after a Start or End, but not after a sample, and at once when an event is hidden", async () => {
    const id = await seedEvent(db, [START, NOON]);
    expect(await complete("player", { name: "Ann" }, "name")).toHaveLength(1);
    const client = (db as unknown as { $client: { query: (sql: string) => unknown } }).$client;
    const query = vi.spyOn(client, "query");
    const listReads = () => {
      const n = query.mock.calls.filter(([sql]) => /group by .*"uid"/i.test(sql)).length;
      query.mockClear();
      return n;
    };
    await seedReading(db, id, ONE);
    holder.ctx?.publicCache.invalidate();
    await complete("player", { name: "Ann" }, "name");
    expect(listReads()).toBe(0);

    await seedReading(db, id, { ...END, alliances: { 1: [[10, "Renamed", 1, 1]] } });
    holder.ctx?.publicCache.invalidate();
    expect(await complete("player", { name: "Renamed" }, "name")).toHaveLength(1);
    expect(listReads()).toBe(1);

    await hideEvent(db, id);
    holder.ctx?.publicCache.invalidate();
    expect(await complete("player", { name: "Renamed" }, "name")).toEqual([]);
    query.mockRestore();
  });
});
