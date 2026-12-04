// `/kills` (issue 922, D169) through the signed route on PGlite: its figures, checked against the page each
// answer links to (D173's, the same read), and what it says when a reading is missing, the readings are in two
// windows, or the gains are paused. Invented names only; the server is at UTC−2.
import { prerender } from "react-dom/static";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { copy } from "@/lib/copy";
import type { Db } from "@/lib/db";
import { openTestDb } from "@/lib/db.test-helpers";
import { textOf } from "@/lib/html.test-helpers";

import { linkOf, listed, lookupCalls, type Holder } from "./lookup-calls.test-helpers";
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
vi.mock("@/lib/env", async (original) => ({
  ...(await original<typeof import("@/lib/env")>()),
  getEnv: () => holder.ctx?.env,
}));
// The commands are not live yet: lookup-off.test.ts checks the real setting.
vi.mock("@/lib/private/lookup-enabled", () => ({ lookupsEnabled: () => true }));
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  after: (task: () => unknown) => holder.after.push(task),
}));
// The page's in-place forms ask for the router; a static render has none.
vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));

const { POST } = await import("./route");
const { makeClock } = await import("@/app/_ui/format");
const { ServerKillsByTime, KILLS_BY_TIME_ID } = await import("@/app/_ui/KillsByTime");
const { memberRange } = await import("@/app/_ui/member-range");
const { MEMBERS_ID } = await import("@/app/_ui/member-views");
const clock = makeClock("en", "Etc/GMT+2");

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
const { reset, ask } = lookupCalls(POST, holder, () => db);
beforeEach(reset);

const finished = [START, NOON, ONE, END];
const NOON_KEY = "2026-11-14T14:00Z";
const ONE_KEY = "2026-11-14T15:00Z";

describe("/kills (issue 922)", () => {
  it("names both readings with their tracker times, the total and where kills come from, most gained first", async () => {
    const id = await seedEvent(db, finished);
    const { text, button } = await ask("kills", { event: String(id), from: NOON_KEY, to: ONE_KEY });
    expect(text).toContain("From 12:00 ST to 13:00 ST · every alliance read at both times");
    expect(text).toContain("Tracker data: 12:00 to 13:00 ST");
    expect(text).toContain("Kills gained: **+50.9K** · Members counted: 3 · Alliances counted: 2");
    expect(listed(text)).toEqual([
      ["1", "Ann", "+38.8K"],
      ["2", "Cy", "+12.0K"],
      ["3", "Bo", "+100"],
    ]);
    expect(text).toContain("Kills can come from attacking, defending or reinforcing.");
    expect(text).not.toContain("so far");
    expect(button).not.toBeNull();
  });

  it("shows the same figures as the page it links to, for the server", async () => {
    const id = await seedEvent(db, finished);
    const { text } = await ask("kills", { event: String(id), from: "12:00", to: "13:00" });
    const { path, hash, search } = linkOf(text);
    expect([path, hash]).toEqual([`/events/${id}`, `#${KILLS_BY_TIME_ID}`]);
    const node = await ServerKillsByTime({ eventId: id, path, search, clock, copy });
    const html = await new Response((await prerender(node)).prelude).text();
    // The sign is its own text node on the page.
    const page = textOf(html).replaceAll("+ ", "+");
    const rows = [...page.matchAll(/(\d+) (\w+) \[ \w+ \] (\+[\d.]+K?)/g)];
    expect(rows.map((m) => m.slice(1, 4))).toEqual(listed(text));
    expect(listed(text)).toHaveLength(3);
    expect(page).toContain("Kills gained 50.9K");
    expect(page).toContain("Members counted 3");
  });

  it("shows the same figures as the alliance page it links to", async () => {
    const id = await seedEvent(db, finished);
    const options = { event: String(id), from: NOON_KEY, to: ONE_KEY, alliance: "1" };
    const { text } = await ask("kills", options);
    const { path, hash, search } = linkOf(text);
    expect([path, hash]).toEqual([`/events/${id}/alliances/1`, `#${MEMBERS_ID}`]);
    expect(search.sort).toBe("killsDelta");
    const page = await memberRange(id, 1, search, path, clock, copy);
    expect(page?.data?.rows.map((r) => [String(r.place), r.name, r.kills])).toEqual([
      ["1", "Ann", 38_800],
      ["2", "Bo", 100],
    ]);
    expect(listed(text)).toEqual([
      ["1", "Ann", "+38.8K"],
      ["2", "Bo", "+100"],
    ]);
    expect(text).toContain("Kills gained: **+38.9K** · Members counted: 2");
  });

  it("never counts an unknown figure as 0: the member is left out and counted apart", async () => {
    const withUnknown: Reading = {
      ...START,
      alliances: {
        1: [
          [10, "Ann", 1_000, 5],
          [11, "Bo", null, 6],
        ],
        2: START.alliances[2] ?? [],
      },
    };
    const id = await seedEvent(db, [withUnknown, NOON, END]);
    const options = { event: String(id), from: "start", to: "end", alliance: "OWL" };
    const { text } = await ask("kills", options);
    expect(text).toContain("From Start (10:00 ST) to End (14:00 ST)");
    expect(listed(text)).toEqual([["1", "Ann", "+39.8K"]]);
    expect(text).toContain("Members counted: 1");
    expect(text).toContain(
      "Not compared: 1 (missing from a reading, or kills unknown in at least one).",
    );
    expect(text).not.toMatch(/Bo\b/);

    // FOX's data at 13:00 is 10 minutes newer than OWL's: no server total can be added (D173 point 3).
    holder.ctx?.publicCache.invalidate();
    const apart: Reading = { ...ONE, tracker: { 2: "15:10" } };
    const later = await seedEvent(db, [START, NOON, apart, END], { eventAtUtc: at("14:01") });
    const server = await ask("kills", { event: String(later), from: NOON_KEY, to: ONE_KEY });
    expect(server.text).toContain(
      "No places or total: the alliances' data is from different times.",
    );
    expect(server.text).toContain("Kills gained: not known");
    expect(listed(server.text)).toEqual([]);
  });

  it("says an alliance has no reading at a time, and puts no other reading in its place", async () => {
    const missed: Reading = { ...ONE, alliances: { 1: "failed", 2: ONE.alliances[2] ?? [] } };
    const id = await seedEvent(db, [START, NOON, missed, END]);
    const options = { event: String(id), from: NOON_KEY, to: ONE_KEY };
    const own = await ask("kills", { ...options, alliance: "1" });
    expect(own.text).toContain("This alliance has no reading at 13:00 ST.");
    expect(listed(own.text)).toEqual([]);
    expect(own.text).not.toContain("End");
    expect(own.button).toBeNull();
  });

  it("names an alliance left out of a server range, and lists no member when the range can't be compared", async () => {
    const missed: Reading = { ...ONE, alliances: { 1: "failed", 2: ONE.alliances[2] ?? [] } };
    const id = await seedEvent(db, [START, NOON, missed, END]);
    const { text } = await ask("kills", { event: String(id), from: NOON_KEY, to: ONE_KEY });
    expect(text).toContain("Alliances not read at that time: \\[OWL\\].");
    expect(text).toContain("Kills gained: **+12.0K** · Members counted: 1 · Alliances counted: 1");
    expect(listed(text)).toEqual([]);
    expect(text).toContain("No member list:");
  });

  it("refuses a typed time with no reading, a time outside the event, and readings in the wrong order", async () => {
    const id = await seedEvent(db, finished);
    const event = String(id);
    for (const from of ["12:10", "09:00", "15:00", "noon", "2026-13-99T99:99Z"]) {
      const answer = await ask("kills", { event, from, to: "end" });
      expect(answer.text).toContain("They run from Start (10:00 ST) to End (14:00 ST).");
      expect(answer.button).toBeNull();
    }
    const backwards = await ask("kills", { event, from: ONE_KEY, to: NOON_KEY });
    expect(backwards.text).toContain("earlier than");
  });

  it("never adds two windows together", async () => {
    const ann = (kills: number): Reading["alliances"] => ({ 1: [[10, "Ann", kills, 5]] });
    const id = await seedEvent(db, [
      { phase: "before", time: "12:00", alliances: ann(0) },
      { phase: "after", time: "12:45", alliances: ann(200), between: true },
      { phase: "before", time: "15:15", alliances: ann(90_000), window: 2, between: true },
      { phase: "after", time: "16:00", alliances: ann(90_300), window: 2 },
    ]);
    const { text, button } = await ask("kills", { event: String(id), from: "start", to: "end" });
    expect(text).toContain("These readings are in different windows of the event.");
    expect(listed(text)).toEqual([]);
    expect(button).toBeNull();
  });

  it("says kills gained are not known while they are paused, in /kills and /player, with nothing to post", async () => {
    const id = await seedEvent(db, finished);
    holder.paused = true;
    const kills = await ask("kills", { event: String(id), from: NOON_KEY, to: ONE_KEY });
    const player = await ask("player", { name: "Ann", event: String(id) });
    for (const { text, button } of [kills, player]) {
      expect(text).toContain("Kills gained are paused while we check them, so they are not known");
      expect(button).toBeNull();
    }
    expect(listed(kills.text)).toEqual([]);
    expect(kills.text).not.toContain("38.8K");
    // Total kills and might stay (D173 point 8); no change is shown for kills.
    expect(player.text).toContain("**13:00 ST** · Kills 40.3K · Might 3.00M (−1.90M)");
    expect(player.text).not.toContain("Largest rise");
  });

  it("says when nobody gained kills, and marks an event whose End is not read as so far", async () => {
    const same: Reading = { ...NOON, alliances: START.alliances };
    const id = await seedEvent(db, [START, same, { ...END, status: "running" }]);
    const { text } = await ask("kills", { event: String(id), from: "start", to: "12:00" });
    expect(text.split("\n")[0]).toContain("**so far**");
    expect(text).toContain("No member gained kills between these readings.");
    expect(text).toContain("Kills gained: **0**");
  });

  it("answers in the asker's language, with English for any other", async () => {
    const id = await seedEvent(db, finished);
    const options = { event: String(id), from: NOON_KEY, to: ONE_KEY };
    const pt = await ask("kills", options, "pt-BR");
    expect(pt.text).toContain("De 12:00 ST até 13:00 ST");
    expect(listed(pt.text)[0]).toEqual(["1", "Ann", "+38,8K"]);
    expect(pt.text).toContain("ataque, defesa ou reforço");
    expect((await ask("kills", options, "fr")).text).toContain("De 12:00 ST à 13:00 ST");
    expect((await ask("kills", options, "ru")).text).toContain("С 12:00 ST до 13:00 ST");
    expect((await ask("kills", options, "de")).text).toContain("From 12:00 ST");
  });
});
