// What a route handler needs from the outside world, in one place. The real one reads the env,
// the clock, the adapters and Neon; route tests replace this module (vi.mock) with fakes and PGlite.
import { groqChat, type ChatModel, type Generation } from "./ai/groq";
import { captureServer, type EventWorkspace } from "./analytics/server";
import { openDb, type Db, type PoolSize } from "./db";
import { getEnv, type Env } from "./env";
import { nextEventCache, type EventCache } from "./event-cache";
import { nextImageCache, type ImageCache } from "./image-cache";
import { nextPublicCache, type PublicCache } from "./public-cache";
import { reporter, type Report } from "./report-error";
import { internal, v1 } from "./sources";
import type { InternalSource, V1Source } from "./sources/types";
import { nextWakeCache, type WakeCache } from "./wake-cache";

export interface AppContext {
  env: Env;
  now: () => Date;
  v1: V1Source;
  internal: InternalSource;
  /** For Discord webhooks. */
  fetch: typeof fetch;
  /** `size` for a page's Pools (lib/page.ts); the driver's defaults otherwise. */
  openDb: (size?: PoolSize) => { db: Db; close: () => Promise<void> };
  /** The event page's shared cache; a write that changes an event invalidates it (issue 327). */
  eventCache: EventCache;
  /** The public pages' shared reads (D143); every write to a table they read invalidates it. */
  publicCache: PublicCache;
  /** What the tick knows without the database between calls (D141). */
  wakeCache: WakeCache;
  /** Drawn player photos, kept across deployments (D182). */
  imageCache: ImageCache;
  /**
   * The notices' Translate and Improve writing (D81), for the workspace that asks (issue 452: its slug and
   * tag go on each `$ai_generation`; null when a Discord server's workspace is gone); null without GROQ_API_KEY.
   */
  ai: ((where: EventWorkspace | null) => ChatModel) | null;
  /**
   * An error caught and carried on from, to PostHog's error tracking (lib/report-error.ts `reportError`,
   * D115's 2026-11-21 amendment): lib/private's way to report without importing analytics (D71). Only
   * `route` and `kind` are read from the context; the error's detail passes the private-field redactor.
   */
  report: Report;
}

/** Each Groq request's metadata to PostHog (D115): one trace id per completion, no text, no key. */
const observeAi =
  (env: Env, send: typeof fetch, where: EventWorkspace | null) =>
  (generations: Generation[]): Promise<void> => {
    const traceId = crypto.randomUUID();
    return captureServer(
      env,
      send,
      generations.map((g) => ({
        event: "$ai_generation",
        properties: { ...g, traceId },
        ...(where && { where }),
      })),
    );
  };

export function getAppContext(): AppContext {
  const env = getEnv();
  const send: typeof fetch = (input, init) => fetch(input, init);
  const groqKey = env.GROQ_API_KEY;
  return {
    env,
    now: () => new Date(),
    v1,
    internal,
    fetch: send,
    openDb: (size) => openDb(undefined, size),
    eventCache: nextEventCache,
    publicCache: nextPublicCache,
    wakeCache: nextWakeCache,
    imageCache: nextImageCache,
    ai: groqKey ? (where) => groqChat(groqKey, send, undefined, observeAi(env, send, where)) : null,
    report: reporter({ env, fetch: send }),
  };
}

/** In lib/env.ts since 2026-11-22, so lib/report-error needs no value from this module (no import cycle). */
export { secretsOf } from "./env";
