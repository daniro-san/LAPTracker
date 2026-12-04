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
  /** `kills-gained-paused` is on (D173 point 8). */
  paused?: boolean;
}

interface Message {
  content?: string;
  embeds?: { description: string }[];
  components?: { components: { custom_id: string; label: string }[] }[];
  allowed_mentions: { parse: string[] };
  flags?: number;
}
interface Answer {
  type: number;
  data?: Partial<Message> & { flags?: number; choices?: { name: string; value: string }[] };
}
type Options = Readonly<Record<string, string | number>>;

export const USER = "700000000000000003";
export const SEND_MESSAGES = String(1n << 11n);
export const SEND_IN_THREADS = String(1n << 38n);
export const MANAGE_THREADS = String(1n << 34n);
/** What tells Discord's text direction: taken out of `text`, kept in `raw`. */
const DIRECTION = /[\u200E\u2068\u2069]/g;

/** A Discord message id made at `time`: the id holds its time. */
export const messageId = (time: Date) =>
  String((BigInt(time.getTime()) - 1_420_070_400_000n) << 22n);

/** The channel as an interaction carries it. */
export interface Channel {
  type: number;
  thread_metadata?: { locked?: boolean };
}
const ORIGIN = "https://laptracker.test";

const base = (locale: string) => ({
  application_id: "900",
  token: "interaction-token",
  guild_id: GUILD as string | undefined,
  channel: { type: 0 } as Channel | undefined,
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
  {
    owner = USER,
    permissions = SEND_MESSAGES,
    channel = { type: 0 },
    id = messageId(NOW),
  }: { owner?: string; permissions?: string; channel?: Channel | null; id?: string | null } = {},
) => {
  const b = base("en-US");
  return {
    ...b,
    type: 3,
    channel: channel ?? undefined,
    member: { ...b.member, permissions },
    data: { custom_id: customId },
    message: { id: id ?? undefined, flags: 64, interaction_metadata: { user: { id: owner } } },
  };
};

/** The page an answer links to. */
export function linkOf(text: string) {
  const url = new URL(/\]\((https:[^)]+)\)$/.exec(text)?.[1] ?? "");
  return { path: url.pathname, hash: url.hash, search: Object.fromEntries(url.searchParams) };
}

/** The members an answer lists: place (one, or the range unknown gains allow), name, kills gained. */
export const listed = (text: string) =>
  [...text.matchAll(/^`(\d+(?:–\d+)?)` (.+?)(?: \\\[\w+\\\])? \*\*(.+)\*\*$/gm)].map((m) =>
    m.slice(1, 4),
  );

/** The route's calls over a fresh database and context; `reset` goes in `beforeEach`. */
export function lookupCalls(
  post: (request: Request) => Promise<Response>,
  holder: Holder,
  db: () => Db,
) {
  let sent: { method: string; url: string; body: Message }[] = [];
  /** Discord's answer to a post in the channel: a status, or none ("timeout"). */
  const discord: { post: number | "timeout" } = { post: 200 };
  const clock = { offset: 0 };

  const reset = async () => {
    await truncateAll(db());
    await seedOgs(db());
    discord.post = 200;
    clock.offset = 0;
    holder.after = [];
    holder.paused = false;
    const { ctx } = testContext(db(), {
      ...TEST_ENV,
      DISCORD_PUBLIC_KEY: PUBLIC_KEY,
      DISCORD_API_BASE_URL: "https://discord.test/api",
    });
    ctx.now = () => new Date(NOW.getTime() + clock.offset * 1000);
    ctx.fetch = async (url, init) => {
      const method = init?.method ?? "GET";
      sent.push({ method, url: String(url), body: JSON.parse(String(init?.body)) as Message });
      const posting = method === "POST" && !sent.at(-1)?.body.flags;
      if (posting && discord.post === "timeout") throw new DOMException("", "TimeoutError");
      return new Response("{}", { status: posting ? Number(discord.post) : 200 });
    };
    holder.ctx = ctx;
  };

  const call = async (payload: unknown) => {
    const { body, signature, timestamp } = signed(payload, undefined, clock.offset);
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
    const raw = edit.body.embeds?.[0]?.description ?? "";
    return {
      raw,
      text: raw.replace(DIRECTION, ""),
      button: edit.body.components?.[0]?.components[0]?.custom_id ?? null,
    };
  };

  /** The choices; `length`: each name's as Discord gets it, with the marks `name` leaves out. */
  const complete = async (name: string, options: Options, focused: string, locale = "en-US") => {
    const { answer } = await call(interaction(name, options, focused, locale));
    expect(answer.type).toBe(8);
    return (answer.data?.choices ?? []).map((c) => {
      const choice = { ...c, name: c.name.replace(DIRECTION, "") };
      return Object.defineProperty(choice, "length", { value: c.name.length }) as typeof choice & {
        length: number;
      };
    });
  };

  /** Moves the app's clock, and the time requests are signed at. */
  const later = (seconds: number) => {
    clock.offset += seconds;
  };

  return { reset, call, runAfter, ask, complete, discord, later };
}
