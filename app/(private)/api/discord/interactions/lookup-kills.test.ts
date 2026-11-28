// `/kills` (issue 922, D169) through the signed route on PGlite: its figures, checked against the page each
// answer links to, and what it says when a reading is missing. Invented names only; the server is at UTC−2.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { copy } from "@/lib/copy";
import type { Db } from "@/lib/db";
import { openTestDb } from "@/lib/db.test-helpers";
import { textOf } from "@/lib/html.test-helpers";

import { linkOf, listed, lookupCalls, type Holder } from "./lookup-calls.test-helpers";
import { at, END, NOON, ONE, seedEvent, START, type Reading } from "./lookup.test-helpers";

const holder = vi.hoisted((): Holder => ({ ctx: null, after: [] }));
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

const { POST } = await import("./route");
const { makeClock } = await import("@/app/_ui/format");
const { memberRange, ServerKillsByTime, KILLS_BY_TIME_ID } = await import("@/app/_ui/KillsByTime");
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
  it("names both readings in ST, the members compared and where kills come from, most gained first", async () => {
    const id = await seedEvent(db, finished);
    const { text } = await ask("kills", { event: String(id), from: NOON_KEY, to: ONE_KEY });
    expect(text).toContain("From 12:00 ST to 13:00 ST · every alliance read at both times");
    expect(listed(text)).toEqual([
      ["1", "Ann", "+38.8K"],
      ["2", "Cy", "+12.0K"],
      ["3", "Bo", "+100"],
    ]);
    expect(text).toContain("Compared: 3 members in both readings.");
    expect(text).toContain("Kills can come from attacking, defending or reinforcing.");
    expect(text).not.toContain("so far");
  });

  it("shows the same figures as the page it links to, for the server", async () => {
    const id = await seedEvent(db, finished);
    const { text } = await ask("kills", { event: String(id), from: "12:00", to: "13:00" });
    const { path, hash, search } = linkOf(text);
    expect([path, hash]).toEqual([`/events/${id}`, `#${KILLS_BY_TIME_ID}`]);
    const html = renderToStaticMarkup(
      await ServerKillsByTime({ eventId: id, path, search, clock, copy }),
    );
    // The sign is its own text node on the page.
    const page = textOf(html).replaceAll("+ ", "+");
    expect(page).toContain("12:00 to 13:00");
    expect(listed(text)).toHaveLength(3);
    const rows = [...page.matchAll(/(\d+) (\w+) \[\w+\] (\+[\d.]+K?)/g)];
    expect(rows.map((m) => m.slice(1, 4))).toEqual(listed(text));
    expect(page).toContain("Members counted 3");
  });

  it("shows the same figures as the alliance page it links to, for part of the event", async () => {
    const id = await seedEvent(db, finished);
    const options = { event: String(id), from: NOON_KEY, to: ONE_KEY, alliance: "1" };
    const { text } = await ask("kills", options);
    const { path, hash, search } = linkOf(text);
    expect([path, hash]).toEqual([`/events/${id}/alliances/1`, `#${MEMBERS_ID}`]);
    expect(search.sort).toBe("killsDelta");
    const page = await memberRange(id, 1, search, path, clock, copy);
    expect(page?.isDefault).toBe(false);
    expect(page?.data?.rows.map((r) => [String(r.place), r.name, r.kills])).toEqual([
      ["1", "Ann", 38_800],
      ["2", "Bo", 100],
    ]);
    expect(listed(text)).toEqual([
      ["1", "Ann", "+38.8K"],
      ["2", "Bo", "+100"],
    ]);
    expect(text).toContain("Compared: 2 members");
  });

  it("takes an alliance's Start to End from the event page, which never counts an unknown figure as 0", async () => {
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
    expect(text).toContain("Compared: 1 member in both readings.");
    expect(text).toContain(
      "Not compared: 1 (missing from a reading, or kills unknown in at least one).",
    );
    const { path, hash, search } = linkOf(text);
    expect([path, hash]).toEqual([`/events/${id}`, `#${KILLS_BY_TIME_ID}`]);
    const html = renderToStaticMarkup(
      await ServerKillsByTime({ eventId: id, path, search, clock, copy }),
    );
    expect(textOf(html)).toContain("Ann [OWL] + 39.8K");
  });

  it("says which reading an alliance missed and which one is used instead", async () => {
    const missed: Reading = { ...ONE, alliances: { 1: "failed", 2: ONE.alliances[2] ?? [] } };
    const id = await seedEvent(db, [START, NOON, missed, END]);
    const options = { event: String(id), from: NOON_KEY, to: ONE_KEY };
    const own = await ask("kills", { ...options, alliance: "1" });
    expect(own.text).toContain(
      "\\[OWL\\] Night Owls was not read at 13:00 ST. Used instead: End (14:00 ST), the nearest usable reading.",
    );
    expect(own.text).toContain("From 12:00 ST to End (14:00 ST)");
    expect(listed(own.text)[0]).toEqual(["1", "Ann", "+39.3K"]);
    expect(linkOf(own.text).search.kills_to).toBe("end");

    const server = await ask("kills", options);
    expect(server.text).toContain(
      "Not counted, no usable reading at one of these times: \\[OWL\\].",
    );
    expect(listed(server.text)).toEqual([["1", "Cy", "+12.0K"]]);
  });

  it("says so when a time typed by hand has no reading, and refuses one outside the event", async () => {
    const id = await seedEvent(db, finished);
    const event = String(id);
    const { text } = await ask("kills", { event, from: "12:10", to: "13:00" });
    expect(text).toContain(
      "There is no reading at 12:10 ST. Used instead: 12:00 ST, the nearest usable reading.",
    );
    expect(listed(text)[0]).toEqual(["1", "Ann", "+38.8K"]);
    for (const from of ["09:00", "15:00", "noon", "2026-13-99T99:99Z"]) {
      const answer = await ask("kills", { event, from, to: "end" });
      expect(answer.text).toContain("They run from Start (10:00 ST) to End (14:00 ST).");
      expect(answer.button).toBeNull();
    }
    const backwards = await ask("kills", { event, from: ONE_KEY, to: NOON_KEY });
    expect(backwards.text).toContain("earlier than");
  });

  it("says when there is nothing to compare, and when nobody gained kills", async () => {
    const early = await seedEvent(db, [START], { name: "Early" });
    const first = await ask("kills", { event: String(early), from: "start", to: "end" });
    expect(first.text).toBe("This event doesn’t have two readings yet.");
    // A new event drops the shared reads (D143), as its write does on the site.
    holder.ctx?.publicCache.invalidate();
    const same: Reading = { ...NOON, alliances: START.alliances };
    const quiet = await seedEvent(db, [START, same], { eventAtUtc: at("13:00") });
    const none = await ask("kills", { event: String(quiet), from: "start", to: "12:00" });
    expect(none.text).toContain("None of the members compared gained kills");
    expect(none.text).toContain("Compared: 3 members");
  });

  it("marks an event whose End is not read as so far", async () => {
    const id = await seedEvent(db, [START, NOON, ONE, { ...END, status: "running" }]);
    const options = { event: String(id), from: "12:00", to: "13:00", alliance: "1" };
    const { text } = await ask("kills", options);
    expect(text.split("\n")[0]).toContain("**so far**");
    // Without an End the alliance page's list has no ± Kills sort; its Kills sort shows the range.
    expect(linkOf(text).search.sort).toBe("kills");
  });

  it("answers in the asker's language, with English for any other", async () => {
    const id = await seedEvent(db, finished);
    const options = { event: String(id), from: NOON_KEY, to: ONE_KEY };
    const pt = await ask("kills", options, "pt-BR");
    expect(pt.text).toContain("De 12:00 ST até 13:00 ST");
    expect(listed(pt.text)[0]).toEqual(["1", "Ann", "+38,8K"]);
    expect(pt.text).toContain("ataque, defesa ou reforço");
    expect((await ask("kills", options, "fr")).text).toContain("De 12:00 ST à 13:00 ST");
    expect((await ask("kills", options, "de")).text).toContain("From 12:00 ST");
  });
});
