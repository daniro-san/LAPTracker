// `/player` (issue 922, D169) through the signed route on PGlite, and what neither command may ever show:
// hidden events, private fields, or a name that acts as markdown, a mention or a link. Invented names only.
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { Db } from "@/lib/db";
import { openTestDb } from "@/lib/db.test-helpers";
import { findBlockedKeys } from "@/lib/queries/blocked-keys";

import { linkOf, lookupCalls, type Holder } from "./lookup-calls.test-helpers";
import { at, END, NOON, ONE, seedEvent, START, type Reading } from "./lookup.test-helpers";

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
// The commands are not live yet: lookup-off.test.ts checks the real setting.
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

const finished = [START, NOON, ONE, END];

describe("/player (issue 922)", () => {
  it("gives kills and might at each reading with their changes, and the largest rise as lib/kills.ts marks it", async () => {
    const id = await seedEvent(db, finished);
    const { text } = await ask("player", { name: "10" });
    expect(text).toContain(
      "**Largest rise: Kills +38.8K between 12:00 ST and 13:00 ST (60 min).**",
    );
    expect(text).toContain("**Start (10:00 ST)** · Kills 1.00K · Might 5.00M\n");
    expect(text).toContain(
      "**13:00 ST** · Kills 40.3K (+38.8K) · Might 3.00M (−1.90M) · since 12:00 ST",
    );
    const link = linkOf(text);
    expect([link.path, link.search, link.hash]).toEqual([
      "/players/10",
      { through: String(id) },
      "#through",
    ]);
  });

  it("shows a reading the player is missing from as no reading, never as 0", async () => {
    const without: Reading = { ...ONE, alliances: { 1: [[11, "Bo", 2_100, 6_000_000]] } };
    const id = await seedEvent(db, [START, NOON, without, END]);
    const { text } = await ask("player", { name: "Ann", event: String(id) });
    expect(text).toContain("13:00 ST · no reading");
    expect(text).toContain("Kills 40.8K (+39.3K) · Might 3.00M (−1.90M) · since 12:00 ST");
    expect(text).not.toMatch(/Kills 0\b/);
  });

  it("leaves out an End still ahead of a running event, and says so far", async () => {
    await seedEvent(db, [START, NOON]);
    const { text } = await ask("player", { name: "Ann" });
    expect(text).toContain("**so far**");
    expect(text).not.toContain("End (");
  });

  it("keeps to Discord's limit on a long event with its newest lines, and says how many are left out", async () => {
    const samples = Array.from({ length: 40 }, (_, i): Reading => {
      const minutes = 12 * 60 + 5 * (i + 1);
      const time = `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
      return { phase: "sample", time, alliances: { 1: [[10, "Ann", 2_000 + i * 999, 5e6 - i]] } };
    });
    await seedEvent(db, [START, ...samples, END]);
    const { text } = await ask("player", { name: "Ann" }, "fr");
    expect(text.length).toBeLessThanOrEqual(4096);
    expect(text).not.toContain("Début (10:00 ST)");
    expect(text).toContain("Fin (14:00 ST)");
    expect(text).toContain("visibles sur la page : 22.");
  });

  it("says there is no such player, and lists two players with one name by ID", async () => {
    const twins: Reading = {
      ...END,
      alliances: { 1: [[10, "Ann", 5, 5]], 2: [[20, "Ann", 9, 9]] },
    };
    await seedEvent(db, [START, NOON, twins]);
    for (const name of ["Nobody", "999999", "'; drop table events; --"]) {
      const { text, button } = await ask("player", { name });
      expect(text).toContain("No player with this name or ID.");
      expect(button).toBeNull();
    }
    const { text, button } = await ask("player", { name: "ann" });
    expect(text).toContain("Ann \\[OWL\\] · ID 10");
    expect(text).toContain("Ann \\[FOX\\] · ID 20");
    expect(button).toBeNull();
    expect((await ask("player", { name: "20" })).text).toContain("**Ann \\[FOX\\]**");
  });
});

describe("hidden events and private fields (issue 922, D28, D163)", () => {
  it("never shows a test or admin-only event, in a completion or when its id is typed by hand", async () => {
    const shown = await seedEvent(db, finished);
    const test = await seedEvent(db, finished, {
      name: "Hidden test",
      isTest: true,
      eventAtUtc: at("14:01"),
    });
    const admin = await seedEvent(db, finished, {
      name: "Hidden admin",
      eventAtUtc: at("14:02"),
      manual: true,
      visibility: "admin",
    });
    for (const command of ["kills", "player"]) {
      const choices = await complete(command, { event: "" }, "event");
      expect(choices.map((c) => c.value)).toEqual([String(shown)]);
    }
    for (const hidden of [test, admin]) {
      const event = String(hidden);
      const kills = await ask("kills", { event, from: "start", to: "end" });
      expect(kills).toMatchObject({
        text: "Event not found. Pick one from the list.",
        button: null,
      });
      const player = await ask("player", { name: "Ann", event });
      expect(player.text).toContain(
        "There are no 15-minute readings of Ann · ID 10 in that event.",
      );
      for (const focused of ["from", "to", "alliance"])
        expect(await complete("kills", { event, [focused]: "" }, focused)).toEqual([]);
    }
  });

  it("never completes or answers for a player seen only in a hidden event", async () => {
    await seedEvent(db, finished, { isTest: true });
    expect(await complete("player", { name: "An" }, "name")).toEqual([]);
    expect((await ask("player", { name: "10" })).text).toContain("No player with this name");
  });

  it("sends none of the private fields stored with the members", async () => {
    const id = await seedEvent(db, finished);
    const event = String(id);
    const answers = [
      await ask("kills", { event, from: "start", to: "end" }),
      await ask("player", { name: "Ann", event }),
      await complete("player", { name: "Ann" }, "name"),
    ];
    // The stored rows do hold them, so the next check can fail.
    expect(findBlockedKeys({ x: 1 })).not.toEqual([]);
    expect(findBlockedKeys(answers)).toEqual([]);
    expect(JSON.stringify(answers)).not.toMatch(/4711|4712|SECRET|online|joined/i);
  });
});

describe("what a name can do in an answer (issue 922)", () => {
  it("shows markdown, mentions and links in a name as text, and cuts a long one", async () => {
    const nasty = "**@everyone** <@1> <@&2> <#3> [a](https://evil.example) `x`";
    const roster = (kills: number): Reading["alliances"] => ({
      1: [
        [10, nasty, kills, 5],
        [11, "‮😀".repeat(60), kills, 5],
      ],
    });
    const id = await seedEvent(db, [
      { ...START, alliances: roster(0) },
      { ...NOON, alliances: roster(50) },
      { ...END, alliances: roster(90) },
    ]);
    const answers = [
      (await ask("kills", { event: String(id), from: "start", to: "end" })).text,
      (await ask("player", { name: "10" })).text,
      (await ask("player", { name: "11" })).text,
    ];
    for (const text of answers) {
      expect(text.length).toBeLessThanOrEqual(4096);
      expect(text).not.toMatch(/@everyone|<@[&\d]|<#\d|evil\.example|[^\\]\*\*@|‮/);
      // Never half of an emoji.
      expect(text).not.toMatch(/\p{Surrogate}/u);
    }
    expect(answers[1]).toContain("\\*\\*@​everyone\\*\\*");
    const choices = [
      ...(await complete("player", { name: "ID 10" }, "name")),
      ...(await complete("player", { name: "ID 11" }, "name")),
    ];
    expect(choices).toHaveLength(2);
    for (const c of choices) {
      expect(c.name.length).toBeLessThanOrEqual(100);
      expect(c.name).not.toMatch(/\p{Surrogate}/u);
      expect(c.name).not.toContain("‮");
    }
  });
});
