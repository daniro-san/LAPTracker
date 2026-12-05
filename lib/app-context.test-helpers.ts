// Test-only: an AppContext over a PGlite Db, fake sources whose rosters are fresh relative to a
// settable clock, and a fetch that records Discord posts instead of sending them.
import type { AppContext } from "./app-context";
import { ago, fakeInternal, fakeV1, minutes, roster, T0 } from "./collector.test-helpers";
import type { Db } from "./db";
import { parseEnv } from "./env";
import type { EventCache } from "./event-cache";
import type { ImageCache } from "./image-cache";
import { decode, encode, joins, type PublicCache } from "./public-cache";
import { reporter } from "./report-error";
import type { WakeCache } from "./wake-cache";

export const TEST_PIN = "482913";
export const TEST_CRON_SECRET = "test".repeat(10); // 40 chars, low entropy: not key-shaped
export const ADMIN_WEBHOOK = "https://discord.com/api/webhooks/1/admin-test";
export const PUBLIC_WEBHOOK = "https://discord.com/api/webhooks/2/public-test";

export const TEST_ENV = parseEnv({
  LAP_API_KEY: "lap_test-placeholder",
  LAP_API_BASE_URL: "https://v1.test/v1",
  LAP_SITE_BASE_URL: "https://site.test/api",
  DATABASE_URL: "postgres://unused.test/db",
  CRON_SECRET: TEST_CRON_SECRET,
  EDIT_PIN: TEST_PIN,
  SERVER_TZ: "Etc/GMT+2",
  EVENT_WEEKDAY: "6",
  EVENT_TIME: "12:00",
  SNAPSHOT_BEFORE: "10:00",
  SNAPSHOT_AFTER: "14:00",
  SNAPSHOT_WINDOW_MIN: "45",
  QUOTA_CHECK_AT: "fri 20:00",
  // Samples off (D69): tests that tick through an event see only its phases; lib/samples.test.ts turns
  // them on.
  SAMPLE_EVERY_MIN: "0",
  NOTIFY_WEBHOOK_ADMIN: ADMIN_WEBHOOK,
  NOTIFY_WEBHOOK_PUBLIC: PUBLIC_WEBHOOK,
});

/** A webhook body as sent: JSON, or multipart `payload_json` with the picture as `files[0]` (D58). */
function readMessage(raw: RequestInit["body"]) {
  const form = raw instanceof FormData ? raw : null;
  const body = JSON.parse(String(form ? form.get("payload_json") : raw)) as Record<string, unknown>;
  const file = form?.get("files[0]");
  return {
    content: String(body.content ?? ""),
    body,
    file: file instanceof File ? file.name : null,
  };
}

/** Next's event cache (lib/event-cache.ts) in memory: values go through JSON as there; nothing expires. */
export function memoryEventCache(): EventCache {
  const values = new Map<string, Promise<unknown>>();
  return {
    read<T>(eventId: number, name: string, _maxAgeS: number, load: () => Promise<T>) {
      const key = `${eventId}:${name}`;
      if (!values.has(key))
        values.set(
          key,
          load().then((v) => JSON.parse(JSON.stringify(v ?? null))),
        );
      return values.get(key) as Promise<T>;
    },
    invalidate(eventId: number) {
      for (const key of values.keys()) if (key.startsWith(`${eventId}:`)) values.delete(key);
    },
  };
}

/** Next's public cache (lib/public-cache.ts) in memory: values go through its JSON text as there, a null is
 * not kept, and nothing expires. */
export function memoryPublicCache(): PublicCache {
  const values = new Map<string, Promise<unknown>>();
  const joined = joins();
  const versionedIds = new Set<string>();
  return {
    join: (name, key, load) => joined.join(name, key, load),
    read<T>(
      name: string,
      key: readonly (string | number | boolean | null)[],
      load: () => Promise<T>,
      versioned = false,
    ) {
      const id = JSON.stringify([name, ...key]);
      if (versioned) versionedIds.add(id);
      const kept = values.get(id) as Promise<T> | undefined;
      if (kept) return kept;
      const read = load().then((v) => decode<T>(encode(v)));
      values.set(id, read);
      void read.then(
        (v) => v === null && values.get(id) === read && values.delete(id),
        () => values.delete(id),
      );
      return read;
    },
    invalidate() {
      for (const id of values.keys()) if (!versionedIds.has(id)) values.delete(id);
      joined.clear();
    },
  };
}

/** Next's wake cache (lib/wake-cache.ts) in memory: a fact is kept once it holds; nothing expires. */
export function memoryWakeCache(): WakeCache {
  const held = new Set<string>();
  return {
    async holds(key, _maxAgeS, check) {
      if (!held.has(key) && (await check())) held.add(key);
      return held.has(key);
    },
    forget() {
      held.clear();
    },
  };
}

/** Next's image cache (lib/image-cache.ts) in memory: a thrown draw keeps nothing; nothing expires. `keys`: what
 * is kept under, for the check that no URL is a key. */
export function memoryImageCache(): ImageCache & { keys: () => string[] } {
  const kept = new Map<string, Awaited<ReturnType<ImageCache["read"]>>>();
  return {
    async read(key, _maxAgeS, draw) {
      const image = kept.get(key) ?? (await draw());
      kept.set(key, image);
      return image;
    },
    keys: () => [...kept.keys()],
  };
}

/** Issue 1248: a webhook asked off API v10, or without Discord's User-Agent, which this stand-in refuses. */
function offV10(url: string, init: RequestInit | undefined): boolean {
  if (!/^https:\/\/discord\.com\/api\/(v\d+\/)?webhooks\//.test(url)) return false;
  const agent = (init?.headers as Record<string, string> | undefined)?.["user-agent"] ?? "";
  return (
    !url.startsWith("https://discord.com/api/v10/webhooks/") || !agent.startsWith("DiscordBot (")
  );
}

export function testContext(db: Db, env = TEST_ENV) {
  const clock = { now: T0 };
  /** `file`: the name of the picture sent with the message (D58), as multipart `files[0]`. */
  type Sent = { url: string; content: string; body: Record<string, unknown>; file: string | null };
  // A stand-in for Discord: POST ?wait=true creates a message and returns its id; PATCH edits one.
  const posts: Sent[] = [];
  const edits: (Sent & { messageId: string })[] = [];
  const messages = new Set<string>();
  const v1 = fakeV1((id) => roster(id, ago(clock.now, minutes(1))));
  const ctx: AppContext = {
    env,
    now: () => clock.now,
    v1,
    internal: fakeInternal(),
    fetch: async (input, init) => {
      if (offV10(String(input), init)) return new Response(null, { status: 400 });
      // `url`: the webhook as configured, so tests compare it with the env's.
      const [url = "", query] = String(input).replace("/api/v10/", "/api/").split("?");
      const sent = { url, ...readMessage(init?.body) };
      if (init?.method === "PATCH") {
        const [hook = "", messageId = ""] = url.split("/messages/");
        if (!messages.has(`${hook}/${messageId}`)) return new Response(null, { status: 404 });
        edits.push({ ...sent, url: hook, messageId });
        return Response.json({ id: messageId });
      }
      posts.push(sent);
      const id = String(1000 + messages.size);
      messages.add(`${url}/${id}`);
      return query === "wait=true" ? Response.json({ id }) : new Response(null, { status: 204 });
    },
    openDb: () => ({ db, close: async () => {} }),
    eventCache: memoryEventCache(),
    publicCache: memoryPublicCache(),
    wakeCache: memoryWakeCache(),
    imageCache: memoryImageCache(),
    ai: null,
    // getAppContext's: PostHog through this fetch, only when `env` turns analytics on.
    report: (error, context) => reporter(ctx)(error, context),
  };
  return { ctx, clock, posts, edits, v1 };
}

/** A request to a route with the given headers; x-real-ip defaults to one address. */
export function request(
  path: string,
  init: { method?: string; headers?: Record<string, string> } = {},
) {
  return new Request(`https://laptracker.test${path}`, {
    method: init.method ?? "POST",
    headers: { "x-real-ip": "198.51.100.1", ...init.headers },
  });
}
