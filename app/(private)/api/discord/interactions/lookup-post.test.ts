// "Post to channel" (issue 922) through the signed route on PGlite: one post for each private answer, whatever
// Discord or the person repeats, and only where they may write. Invented names and ids only.
import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { Db } from "@/lib/db";
import { openTestDb } from "@/lib/db.test-helpers";
import { NOW, purgeOldPostClaims } from "@/lib/private/discord-interaction.test-helpers";
import { LOOKUPS_PER_MINUTE } from "@/lib/private/discord-lookup";
import { events, snapshots, workspaces } from "@/lib/schema";
import { workspaceFeatures } from "@/lib/schema-features";
import { pushMarks } from "@/lib/schema-push";

import {
  lookupCalls,
  MANAGE_THREADS,
  messageId,
  press,
  SEND_IN_THREADS,
  SEND_MESSAGES,
  USER,
  type Channel,
  type Holder,
} from "./lookup-calls.test-helpers";
import { END, NOON, ONE, seedEvent, START } from "./lookup.test-helpers";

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
const { reset, call, runAfter, ask, discord, later } = lookupCalls(POST, holder, () => db);
beforeEach(reset);

const asked = async (to = "13:00") => {
  const id = await seedEvent(db, [START, NOON, ONE, END]);
  const answer = await ask("kills", { event: String(id), from: "12:00", to, alliance: "1" });
  return { id, ...answer, button: answer.button ?? "" };
};
type Sent = Awaited<ReturnType<typeof runAfter>>;
/** The messages everyone in the channel sees. */
const posts = (sent: Sent) => sent.filter((s) => s.method === "POST" && !s.body.flags);
/** The lines only the person who pressed sees. */
const told = (sent: Sent) =>
  sent.filter((s) => s.method === "POST" && s.body.flags === 64).map((s) => s.body.content);
const edits = (sent: Sent) => sent.filter((s) => s.method === "PATCH");

describe("one post for each answer (issue 922)", () => {
  it("posts the answer the asker saw, says who asked, pings no one, and takes the button away", async () => {
    const { raw, button } = await asked();
    expect(button.length).toBeLessThanOrEqual(100);
    // Discord gets its answer at once, with nothing on the message changed until the post is made.
    expect((await call(press(button))).answer).toEqual({ type: 6 });
    const sent = await runAfter();
    expect(posts(sent)).toMatchObject([
      {
        url: "https://discord.test/api/webhooks/900/interaction-token",
        body: {
          content: `-# Asked by <@${USER}>`,
          embeds: [{ description: raw }],
          allowed_mentions: { parse: [] },
        },
      },
    ]);
    expect(edits(sent)[0]?.body).toMatchObject({
      content: "Posted in the channel.",
      components: [],
    });
  });

  it("makes one post from two presses at once, and from the same request sent again later", async () => {
    const { button } = await asked();
    const same = press(button);
    await Promise.all([call(same), call(same)]);
    const [first, second] = holder.after.splice(0);
    const done = Promise.all([first?.(), second?.()]);
    holder.after = [() => done];
    const sent = await runAfter();
    expect(posts(sent)).toHaveLength(1);
    expect(told(sent)).toEqual([expect.stringContaining("already posted, or is being posted")]);
    expect(edits(sent)).toHaveLength(1);

    await call(same);
    const again = await runAfter();
    expect(posts(again)).toEqual([]);
    expect(told(again)).toHaveLength(1);
    expect(edits(again)).toEqual([]);
    // Another answer of the same person is a post of its own.
    await call(press(button, { id: messageId(new Date(NOW.getTime() - 5_000)) }));
    expect(posts(await runAfter())).toHaveLength(1);
  });

  it("lets a person press again only after Discord clearly refused the post", async () => {
    const { button } = await asked();
    discord.post = 403;
    await call(press(button));
    const refused = await runAfter();
    expect(edits(refused)[0]?.body.content).toBe("It couldn’t be posted. Try again.");
    expect(edits(refused)[0]?.body.components?.[0]?.components[0]?.custom_id).toBe(button);
    discord.post = 200;
    await call(press(button));
    expect(posts(await runAfter())).toHaveLength(1);
  });

  it.each([["timeout"], [500], [502], [408]] as const)(
    "never posts again after %s, which may have posted, and says to check the channel",
    async (failure) => {
      const { button } = await asked();
      discord.post = failure;
      await call(press(button));
      const sent = await runAfter();
      expect(posts(sent)).toHaveLength(1);
      expect(edits(sent)[0]?.body.content).toContain("Check the channel");
      expect(edits(sent)[0]?.body.components).toEqual([]);
      discord.post = 200;
      await call(press(button));
      const again = await runAfter();
      expect(posts(again)).toEqual([]);
      expect(told(again)[0]).toContain("Check the channel");
    },
  );

  it("keeps only a keyed hash of the message's id, deletes it later, and refuses an answer older than that", async () => {
    const { button } = await asked();
    const id = messageId(NOW);
    await call(press(button));
    await runAfter();
    const [claim] = await db.select().from(pushMarks);
    expect(claim?.key).toMatch(/^lookup-post:[0-9a-f]{64}$/);
    expect(JSON.stringify(claim)).not.toContain(id);
    const { createHash } = await import("node:crypto");
    expect(claim?.key).not.toContain(createHash("sha256").update(id).digest("hex"));

    // A row of another feature in the same table is never touched.
    const other = { workspaceId: claim?.workspaceId ?? 0, key: "night:2020-01-01", value: "1" };
    await db.insert(pushMarks).values({ ...other, sentAt: new Date(0) });
    // As long as the answer can be posted, its claim is kept.
    const hours = (n: number) => new Date(NOW.getTime() + n * 3_600_000);
    expect(await purgeOldPostClaims(db, hours(24))).toBe(0);
    later(24 * 3600 + 1);
    const { answer } = await call(press(button));
    expect(answer.data?.content).toContain("too old to post");
    expect(await purgeOldPostClaims(db, hours(49))).toBe(1);
    expect((await db.select().from(pushMarks)).map((r) => r.key)).toEqual([other.key]);
  });

  it("refuses a press whose message has no id it can claim", async () => {
    const { button } = await asked();
    for (const id of [null, "", "abc", "1".repeat(30)]) {
      const { answer } = await call(press(button, { id }));
      expect(answer.data?.content).toContain("too old to post");
    }
    expect(holder.after).toEqual([]);
  });
});

describe("who may post, and where (issue 922)", () => {
  const thread = (type: number, locked?: boolean): Channel => ({
    type,
    thread_metadata: { ...(locked !== undefined && { locked }) },
  });
  const both = (...bits: string[]) => String(bits.reduce((sum, b) => sum | BigInt(b), 0n));
  it.each<[string, Channel | null, string, boolean]>([
    ["a text channel", { type: 0 }, SEND_MESSAGES, true],
    ["a text channel, thread permission only", { type: 0 }, SEND_IN_THREADS, false],
    ["an announcement channel", { type: 5 }, SEND_MESSAGES, true],
    ["a public thread or a forum post", thread(11, false), SEND_IN_THREADS, true],
    ["a public thread, channel permission only", thread(11, false), SEND_MESSAGES, false],
    ["an announcement thread", thread(10, false), SEND_IN_THREADS, true],
    ["a private thread", thread(12, false), SEND_IN_THREADS, true],
    ["a private thread, channel permission only", thread(12, false), SEND_MESSAGES, false],
    ["a locked thread", thread(11, true), SEND_IN_THREADS, false],
    [
      "a locked thread, its moderator",
      thread(11, true),
      both(SEND_IN_THREADS, MANAGE_THREADS),
      true,
    ],
    ["a thread that may be locked", thread(11), SEND_IN_THREADS, false],
    ["a thread with no details", { type: 12 }, SEND_IN_THREADS, false],
    ["a forum itself", { type: 15 }, both(SEND_MESSAGES, SEND_IN_THREADS), false],
    ["a voice channel", { type: 2 }, SEND_MESSAGES, false],
    ["an unknown kind of channel", { type: 99 }, both(SEND_MESSAGES, SEND_IN_THREADS), false],
    ["no channel at all", null, both(SEND_MESSAGES, SEND_IN_THREADS), false],
  ])("in %s", async (_name, channel, permissions, allowed) => {
    const { button } = await asked();
    const { answer } = await call(press(button, { channel, permissions }));
    expect(posts(await runAfter())).toHaveLength(allowed ? 1 : 0);
    if (!allowed) expect(answer.data?.content).toBe("You can’t post in this channel.");
  });

  it("posts nothing for another person or a button that is not ours", async () => {
    const { button } = await asked();
    const other = await call(press(button, { owner: "700000000000000009" }));
    expect(other.answer.data?.content).toContain("Only the person who opened this");
    expect((await call(press("lookup|kills|1|start"))).status).toBe(400);
    expect(holder.after).toEqual([]);
  });

  it("checks the switch and the person's limit again on the press", async () => {
    const { button } = await asked();
    const [ws] = await db.select().from(workspaces);
    const workspaceId = ws?.id ?? 0;
    const off = { discord_kills: false };
    await db.insert(workspaceFeatures).values({ workspaceId, switches: off });
    const refused = await call(press(button));
    expect(refused.answer.data?.content).toBe("This command is turned off for your alliance.");
    await db.delete(workspaceFeatures);
    for (let i = 1; i < LOOKUPS_PER_MINUTE; i++) await call(press("lookup|player|10|1"));
    holder.after = [];
    const limited = await call(press(button));
    expect(limited.answer.data?.content).toContain(`Up to ${LOOKUPS_PER_MINUTE} lookups`);
    expect(holder.after).toEqual([]);
  });
});

describe("when the figures changed before the post (issue 922)", () => {
  it("posts nothing of an event hidden after the answer, and clears the private message", async () => {
    const { id, button } = await asked();
    await db.update(events).set({ visibility: "admin" }).where(eq(events.id, id));
    holder.ctx?.publicCache.invalidate();
    await call(press(button));
    const sent = await runAfter();
    expect(posts(sent)).toEqual([]);
    expect(edits(sent)[0]?.body).toMatchObject({ components: [] });
    expect(JSON.stringify(edits(sent)[0]?.body)).toContain("Event not found.");
  });

  /** What the private message becomes: a line above the answer, with the answer and the button as they were. */
  const keepsAnswer = (sent: Sent, line: string) => {
    expect(posts(sent)).toEqual([]);
    expect(edits(sent)[0]?.body.content).toContain(line);
    expect(edits(sent)[0]?.body).not.toHaveProperty("embeds");
    expect(edits(sent)[0]?.body).not.toHaveProperty("components");
  };

  it("says the End is being read again, and keeps the answer and the button until it is", async () => {
    const { id, button } = await asked("end");
    const end = eq(snapshots.phase, "after");
    await db.update(snapshots).set({ status: "running", startedAt: NOW }).where(end);
    holder.ctx?.publicCache.invalidate();
    await call(press(button));
    keepsAnswer(await runAfter(), "The End is being read now.");
    const command = await ask("kills", { event: String(id), from: "12:00", to: "end" });
    expect(command.text).toContain("The End is being read now.");

    await db.update(snapshots).set({ status: "complete" }).where(end);
    holder.ctx?.publicCache.invalidate();
    await call(press(button));
    expect(posts(await runAfter())).toHaveLength(1);
  });

  it("keeps the answer and the button when the figures cannot be read, and posts on the next press", async () => {
    const { button } = await asked();
    const ctx = holder.ctx;
    if (!ctx) throw new Error("no context");
    const read = vi.spyOn(ctx.publicCache, "read").mockRejectedValue(new Error("down"));
    await call(press(button));
    keepsAnswer(await runAfter(), "The figures couldn’t be read.");
    read.mockRestore();
    await call(press(button));
    expect(posts(await runAfter())).toHaveLength(1);
  });
});
