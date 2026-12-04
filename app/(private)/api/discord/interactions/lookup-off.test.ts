// `/kills` and `/player` are not enabled yet (issue 922): the route refuses them with the app's real setting,
// which the other lookup tests replace (lib/private/lookup-enabled.ts), even when Discord still has an old
// registration and the workspace has both switches on. Invented names and ids only.
import { beforeAll, beforeEach, expect, it, vi } from "vitest";

import type { Db } from "@/lib/db";
import { openTestDb } from "@/lib/db.test-helpers";
import { authAttempts } from "@/lib/schema";

import { interaction, lookupCalls, press, type Holder } from "./lookup-calls.test-helpers";
import { END, NOON, seedEvent, START } from "./lookup.test-helpers";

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
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  after: (task: () => unknown) => holder.after.push(task),
}));

const { POST } = await import("./route");

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
const { reset, call } = lookupCalls(POST, holder, () => db);
beforeEach(reset);

it("refuses the commands, their completion and an old Post button, and reads and counts nothing", async () => {
  const event = String(await seedEvent(db, [START, NOON, END]));
  const off = "This command is turned off for your alliance.";
  for (const payload of [
    interaction("kills", { event, from: "start", to: "end" }),
    interaction("player", { name: "Ann" }),
    press(`lookup|kills|${event}|start|end|`),
    press(`lookup|player|10|${event}`),
  ]) {
    const { answer } = await call(payload);
    expect(answer).toMatchObject({ type: 4, data: { content: off, flags: 64 } });
  }
  for (const [name, options] of [
    ["kills", { event: "" }],
    ["player", { name: "Ann" }],
  ] as const) {
    const focused = Object.keys(options)[0];
    const { answer } = await call(interaction(name, options, focused));
    expect(answer).toEqual({ type: 8, data: { choices: [] } });
  }
  expect(holder.after).toEqual([]);
  expect(await db.select().from(authAttempts)).toEqual([]);
});
