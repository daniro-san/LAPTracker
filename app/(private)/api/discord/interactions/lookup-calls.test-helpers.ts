// Test-only (issue 922): `/kills` and `/player` as Discord calls them. Each test file mocks the runtime seams
// itself (`vi.mock` is per file) into a `Holder`; this signs the interactions, calls the route, runs what it
// left for after the response and records what it sends to Discord. Invented ids only.
import { expect } from "vitest";

import type { AppContext } from "@/lib/app-context";
import { TEST_ENV, testContext } from "@/lib/app-context.test-helpers";
import type { Db } from "@/lib/db";
import { truncateAll } from "@/lib/db.test-helpers";
import {
  GUILD,
  NOW,
  PUBLIC_KEY,
  seedOgs,
  signed,
} from "@/lib/private/discord-interaction.test-helpers";

export interface Holder {
  ctx: AppContext | null;
  after: (() => unknown)[];
}

interface Message {
  content?: string;
  embeds?: { description: string }[];
  components?: { components: { custom_id: string; label: string }[] }[];
  allowed_mentions: { parse: string[] };
}
interface Answer {
  type: number;
  data?: Partial<Message> & { flags?: number; choices?: { name: string; value: string }[] };
}
type Options = Readonly<Record<string, string | number>>;

export const USER = "700000000000000003";
const SEND_MESSAGES = String(1 << 11);
const ORIGIN = "https://laptracker.test";

const base = (locale: string) => ({
  application_id: "900",
  token: "interaction-token",
  guild_id: GUILD as string | undefined,
  locale,
  member: {
    nick: "Moss",
    roles: [],
    permissions: SEND_MESSAGES,
    user: { id: USER, username: "moss" },
  },
});

/** The command as Discord sends it, or its completion while `focused` is typed. */
export const interaction = (
  name: string,
  options: Options,
  focused?: string,
  locale = "en-US",
) => ({
  ...base(locale),
  type: focused ? 4 : 2,
  data: {
    name,
    type: 1,
    options: Object.entries(options).map(([option, value]) => ({
      name: option,
      type: 3,
      value,
      ...(option === focused && { focused: true }),
    })),
  },
});

/** A press on "Post to channel" under the private answer `owner` got. */
export const press = (
  customId: string,
  { owner = USER, permissions = SEND_MESSAGES }: { owner?: string; permissions?: string } = {},
) => {
  const b = base("en-US");
  return {
    ...b,
    type: 3,
    member: { ...b.member, permissions },
    data: { custom_id: customId },
    message: { flags: 64, interaction_metadata: { user: { id: owner } } },
  };
};

/** The page an answer links to. */
export function linkOf(text: string) {
  const url = new URL(/\]\((https:[^)]+)\)$/.exec(text)?.[1] ?? "");
  return { path: url.pathname, hash: url.hash, search: Object.fromEntries(url.searchParams) };
}

/** The members an answer lists: place, name, kills gained. */
export const listed = (text: string) =>
  [...text.matchAll(/^`(\d+)` (.+?)(?: \\\[\w+\\\])? \*\*(.+)\*\*$/gm)].map((m) => m.slice(1, 4));

/** The route's calls over a fresh database and context; `reset` goes in `beforeEach`. */
export function lookupCalls(
  post: (request: Request) => Promise<Response>,
  holder: Holder,
  db: () => Db,
) {
  let sent: { method: string; url: string; body: Message }[] = [];
  const discord = { failPosts: false };

  const reset = async () => {
    await truncateAll(db());
    await seedOgs(db());
    discord.failPosts = false;
    holder.after = [];
    const { ctx, clock } = testContext(db(), {
      ...TEST_ENV,
      DISCORD_PUBLIC_KEY: PUBLIC_KEY,
      DISCORD_API_BASE_URL: "https://discord.test/api",
    });
    clock.now = NOW;
    ctx.fetch = async (url, init) => {
      const method = init?.method ?? "GET";
      sent.push({ method, url: String(url), body: JSON.parse(String(init?.body)) as Message });
      return new Response("{}", { status: discord.failPosts && method === "POST" ? 403 : 200 });
    };
    holder.ctx = ctx;
  };

  const call = async (payload: unknown) => {
    const { body, signature, timestamp } = signed(payload);
    const headers = { "x-signature-ed25519": signature, "x-signature-timestamp": timestamp };
    const path = `${ORIGIN}/api/discord/interactions`;
    const res = await post(new Request(path, { method: "POST", body, headers }));
    return { status: res.status, answer: (await res.json()) as Answer };
  };

  /** Runs what the route left for after its response; the messages sent to Discord. */
  const runAfter = async () => {
    const tasks = holder.after.splice(0);
    sent = [];
    for (const task of tasks) await task();
    return sent.filter((s) => s.url.startsWith("https://discord.test"));
  };

  /** The private answer's text and Post button (its custom_id) once its reading is done. */
  const ask = async (name: string, options: Options, locale = "en-US") => {
    const { answer } = await call(interaction(name, options, undefined, locale));
    expect(answer).toEqual({ type: 5, data: { flags: 64 } });
    const [edit] = await runAfter();
    if (!edit) throw new Error("no edit");
    expect(edit.method).toBe("PATCH");
    expect(edit.body.allowed_mentions).toEqual({ parse: [] });
    const text = edit.body.embeds?.[0]?.description ?? "";
    return { text, button: edit.body.components?.[0]?.components[0]?.custom_id ?? null };
  };

  const complete = async (name: string, options: Options, focused: string) => {
    const { answer } = await call(interaction(name, options, focused));
    expect(answer.type).toBe(8);
    return answer.data?.choices ?? [];
  };

  return { reset, call, runAfter, ask, complete, discord };
}
