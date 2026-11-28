// Who may use `/kills` and `/player` (issue 922, D126, D169), their completion, and "Post to channel",
// through the signed route on PGlite. Invented names and ids only.
import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { LOOKUP_TYPED_MAX } from "@/lib/app-commands";
import type { AppContext } from "@/lib/app-context";
import type { Db } from "@/lib/db";
import { openTestDb } from "@/lib/db.test-helpers";
import { seedWorkspaceWithout } from "@/lib/private/discord-interaction.test-helpers";
import { LOOKUPS_PER_MINUTE } from "@/lib/private/discord-lookup";
import { authAttempts, events } from "@/lib/schema";

import { interaction, lookupCalls, press, USER, type Holder } from "./lookup-calls.test-helpers";
import { END, NOON, ONE, seedEvent, START, type Reading } from "./lookup.test-helpers";

const holder = vi.hoisted((): Holder => ({ ctx: null, after: [] }));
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
const { reset, call, runAfter, ask, complete, discord } = lookupCalls(POST, holder, () => db);
beforeEach(reset);

const finished = [START, NOON, ONE, END];
const NOON_KEY = "2026-11-14T14:00Z";
const ONE_KEY = "2026-11-14T15:00Z";

describe("completion (issue 922)", () => {
  it("offers the event's readings, marks one not read, and only later ones for “to”", async () => {
    const missed: Reading = { ...ONE, alliances: { 1: "failed", 2: ONE.alliances[2] ?? [] } };
    const event = String(await seedEvent(db, [START, NOON, missed, END]));
    const from = await complete("kills", { event, alliance: "1", from: "" }, "from");
    expect(from).toEqual([
      { name: "Start (10:00 ST)", value: "start" },
      { name: "12:00 ST", value: NOON_KEY },
      { name: "13:00 ST · not read", value: ONE_KEY },
      { name: "End (14:00 ST)", value: "end" },
    ]);
    const to = await complete("kills", { event, from: NOON_KEY, to: "" }, "to");
    expect(to.map((c) => c.value)).toEqual([ONE_KEY, "end"]);
    const alliance = await complete("kills", { event, alliance: "fo" }, "alliance");
    expect(alliance).toEqual([{ name: "[FOX] Quick Foxes", value: "2" }]);
  });

  it("offers at most 25 players, the closest name first, with no database query once warm", async () => {
    const many = Array.from({ length: 40 }, (_, i): [number, string, number, number] => [
      100 + i,
      `Joann ${i}`,
      1,
      1,
    ]);
    const roster: Reading = { ...START, alliances: { 1: [[10, "Ann", 1, 1], ...many] } };
    const id = await seedEvent(db, [roster, NOON]);
    const event = String(id);
    const steps = [
      ["player", { name: "ann" }, "name"],
      ["kills", { event: "nov" }, "event"],
      ["kills", { event, from: "1" }, "from"],
      ["kills", { event, alliance: "ow" }, "alliance"],
    ] as const;
    const typeEach = async () => {
      for (const [command, options, focused] of steps) await complete(command, options, focused);
    };
    const choices = await complete("player", { name: "ann" }, "name");
    expect(choices).toHaveLength(25);
    expect(choices?.[0]).toEqual({ name: "Ann [OWL] · ID 10", value: "10" });
    await typeEach();

    const client = (db as unknown as { $client: { query: () => unknown } }).$client;
    const query = vi.spyOn(client, "query");
    for (const typed of ["a", "an", "joann 3", "Robert'); --"])
      await complete("player", { name: typed }, "name");
    await typeEach();
    expect(query).not.toHaveBeenCalled();
    // The spy does see queries: the command itself is checked in the database.
    await ask("player", { name: "Ann" });
    expect(query).toHaveBeenCalled();
    query.mockRestore();
  });
});

describe("who may ask (issue 922, D126, D169)", () => {
  const OTHER_GUILD = "1544808864262914077";

  it("answers nothing in a server with no workspace, in a direct message, or while turned off", async () => {
    const id = await seedEvent(db, finished);
    const kills = interaction("kills", { event: String(id), from: "start", to: "end" });
    const completion = interaction("player", { name: "Ann" }, "name");
    for (const payload of [
      { ...kills, guild_id: undefined },
      { ...kills, guild_id: OTHER_GUILD },
    ]) {
      const { answer } = await call(payload);
      expect(answer.data?.content).toContain("has no Officers’ Desk yet");
      expect(answer.data?.flags).toBe(64);
    }
    const elsewhere = await call({ ...completion, guild_id: OTHER_GUILD });
    expect(elsewhere.answer.data?.choices).toEqual([]);

    await seedWorkspaceWithout(db, OTHER_GUILD, ["discord_kills", "discord_player"]);
    const off = await call({ ...kills, guild_id: OTHER_GUILD });
    expect(off.answer.data?.content).toBe("This command is turned off for your alliance.");
    const noChoices = await call({ ...completion, guild_id: OTHER_GUILD });
    expect(noChoices.answer.data?.choices).toEqual([]);
    expect(holder.after).toEqual([]);
  });

  it("stops one person after the limit, keeps no Discord id, and logs codes only", async () => {
    const log = vi.spyOn(console, "info").mockImplementation(() => undefined);
    const id = await seedEvent(db, finished);
    const options = { event: String(id), name: "Ann" };
    for (let i = 0; i < LOOKUPS_PER_MINUTE; i++) await ask("player", options);
    const { answer } = await call(interaction("player", options));
    expect(answer.data?.content).toContain(`Up to ${LOOKUPS_PER_MINUTE} lookups a minute.`);
    const keys = (await db.select().from(authAttempts)).map((r) => r.key);
    expect(keys.join()).toMatch(/^lookup:[0-9a-f]{32}$/);
    const lines = log.mock.calls.map((c) => String(c[0]));
    log.mockRestore();
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines)
      expect(line).toMatch(/^\{"code":"discord\.lookup\.[a-z_.]+"(,"ms":\d+)?\}$/);
  });

  it("answers with a plain line, and logs no message, when the reads fail", async () => {
    const id = await seedEvent(db, finished);
    const log = vi.spyOn(console, "info").mockImplementation(() => undefined);
    const ctx = holder.ctx as AppContext;
    vi.spyOn(ctx.publicCache, "read").mockRejectedValue(new Error("Ann's query failed"));
    await call(interaction("kills", { event: String(id), from: "start", to: "end" }));
    const [edit] = await runAfter();
    expect(edit?.body.content).toContain("The figures couldn’t be read.");
    expect(await complete("player", { name: "Ann" }, "name")).toEqual([]);
    const logged = JSON.stringify(log.mock.calls);
    log.mockRestore();
    expect(logged).toContain("discord.lookup.failed.kills");
    expect(logged).not.toContain("Ann");
  });

  it("ignores an option longer than Discord allows or of another type", async () => {
    await seedEvent(db, finished);
    for (const event of ["1".repeat(LOOKUP_TYPED_MAX + 1), 1]) {
      const { text } = await ask("kills", { event, from: "start", to: "end" });
      expect(text).toContain("Event not found.");
    }
  });
});

describe("“Post to channel” (issue 922)", () => {
  const asked = async () => {
    const id = await seedEvent(db, finished);
    const options = { event: String(id), from: "12:10", to: "13:00", alliance: "1" };
    const answer = await ask("kills", options);
    return { id, ...answer, button: answer.button ?? "" };
  };

  it("posts the answer the asker saw, says who asked, pings no one, and removes the button", async () => {
    const { text, button } = await asked();
    expect(button.length).toBeLessThanOrEqual(100);
    const { answer } = await call(press(button));
    expect(answer).toEqual({ type: 7, data: { content: "Posting…", components: [] } });
    const [posted, edited] = await runAfter();
    expect(posted).toMatchObject({
      method: "POST",
      url: "https://discord.test/api/webhooks/900/interaction-token",
      body: {
        content: `-# Asked by <@${USER}>`,
        embeds: [{ description: text }],
        allowed_mentions: { parse: [] },
      },
    });
    expect(posted?.body).not.toHaveProperty("flags");
    expect(edited?.body).toMatchObject({ content: "Posted in the channel.", components: [] });
  });

  it("gives the button back when Discord refuses the post", async () => {
    const { button } = await asked();
    discord.failPosts = true;
    await call(press(button));
    const [, edited] = await runAfter();
    expect(edited?.body.content).toBe("It couldn’t be posted. Try again.");
    expect(edited?.body.components?.[0]?.components[0]?.custom_id).toBe(button);
  });

  it("posts nothing for another person, or for one who may not write there", async () => {
    const { button } = await asked();
    const other = await call(press(button, { owner: "700000000000000009" }));
    expect(other.answer.data?.content).toContain("Only the person who opened this");
    const muted = await call(press(button, { permissions: "0" }));
    expect(muted.answer.data?.content).toBe("You can’t post in this channel.");
    const forged = await call(press("lookup|kills|1|start"));
    expect(forged.status).toBe(400);
    expect(holder.after).toEqual([]);
  });

  it("posts nothing of an event hidden after the answer, and clears the private message", async () => {
    const { id, button } = await asked();
    await db.update(events).set({ visibility: "admin" }).where(eq(events.id, id));
    holder.ctx?.publicCache.invalidate();
    await call(press(button));
    const calls = await runAfter();
    expect(calls.map((c) => c.method)).toEqual(["PATCH"]);
    expect(calls[0]?.body).toMatchObject({
      embeds: [{ description: "Event not found. Pick one from the list." }],
      components: [],
    });
  });
});
