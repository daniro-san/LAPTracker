// Documented API adapter (/v1, the primary and only required source, plan §2, §3.5).
// Every call spends 1 of 1,000 daily requests, retries and /v1/quota included.
import { z } from "zod";

import { MAX_RETRIES } from "../budget";
import { getSourceEnv } from "../env";
import { redact } from "../redact";
import { readBody, rosterFields, TIMEOUT_MS, toSnapshotInput, USER_AGENT } from "./shared";
import {
  type AllianceSnapshotInput,
  type CallOptions,
  NotFoundError,
  type OnAttempt,
  type PlayerSquadsInput,
  type ProbeAnswer,
  type Quota,
  QuotaExhaustedError,
  RequestError,
  type UnionId,
  type UpstreamDetail,
  UpstreamError,
} from "./types";
import { playerSchema, toPlayerSquads } from "./v1-player";

const MAX_IN_FLIGHT = 4;
const BACKOFF_MS = [1000, 2000, 4000] as const;
const JITTER_MS = 250;
/** A Retry-After above this is clamped, so one header cannot outlast the route's maxDuration. */
const MAX_RETRY_AFTER_MS = 30_000;
const RETRYABLE = new Set([502, 503, 504]);
/** What an error answer keeps for /admin (D61): these headers and the body's first characters. */
const DETAIL_HEADERS = [
  "retry-after",
  "content-type",
  "date",
  "server",
  "cf-ray",
  "x-request-id",
  "x-cache",
];
const DETAIL_BODY_CHARS = 1000;

const quotaSchema = z.object({
  limit: z.number().int(),
  used: z.number().int(),
  remaining: z.number().int(),
});

// The alliance response is a flat object, no wrapper (plan §2).
const allianceSchema = z.object({
  ...rosterFields,
  // Optional: only the KvK opponent's reads check it (D152), and a missing one never fails a run.
  sid: z.number().int().nullish(),
  cached: z.boolean(),
  quota: quotaSchema,
});
const quotaResponseSchema = z.object({ quota: quotaSchema });

let inFlight = 0;
const waiting: (() => void)[] = [];

/** Concurrency cap shared by every /v1 call in this process. */
async function limited<T>(task: () => Promise<T>): Promise<T> {
  if (inFlight < MAX_IN_FLIGHT) inFlight++;
  else await new Promise<void>((resolve) => waiting.push(resolve));
  try {
    return await task();
  } finally {
    const next = waiting.shift();
    if (next) next();
    else inFlight--;
  }
}

function retryDelayMs(attempt: number, retryAfter: string | null): number {
  const seconds = retryAfter === null ? NaN : Number(retryAfter);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.min(seconds * 1000, MAX_RETRY_AFTER_MS);
  return (BACKOFF_MS[attempt] ?? 4000) + Math.random() * JITTER_MS;
}

/** The backoff wait; the run's signal (deadline, a worker's throw) ends it at once. */
const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    signal?.throwIfAborted();
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(signal.reason);
      },
      { once: true },
    );
  });

/** An HTTP error answer as /admin shows it: path, status, the headers that help, the body's start. */
async function httpDetail(path: string, response: Response): Promise<UpstreamDetail> {
  const body = await response.text().catch(() => "");
  const headers = Object.fromEntries(
    DETAIL_HEADERS.flatMap((h) => {
      const value = response.headers.get(h);
      return value === null ? [] : [[h, value]];
    }),
  );
  // Redacted before the cut, so a value cut at the edge is still recognised.
  const detail = redact({ path, status: response.status, headers, body }) as UpstreamDetail;
  return { ...detail, body: detail.body?.slice(0, DETAIL_BODY_CHARS) ?? "" };
}

/** The path as an error's message names it: a player's uid never is (D115, 2026-11-21). */
export const shownPath = (path: string) => path.replace(/^\/players\/\d+/, "/players/[uid]");

/** A request with no HTTP answer, as /admin shows it: the path, the timeout or the network cause. */
function noAnswerDetail(path: string, e: unknown, timeoutMs: number): UpstreamDetail {
  const inner = e instanceof Error && e.cause instanceof Error ? e.cause : e;
  const cause = inner instanceof Error ? `${inner.name}: ${inner.message}` : String(inner);
  const timeout = e instanceof Error && e.name === "TimeoutError";
  return redact({ path, ...(timeout && { timeoutMs }), cause }) as UpstreamDetail;
}

/** The error a non-2xx answer ends the call with, or null when the call is tried again. */
async function answerError(
  path: string,
  response: Response,
  attempt: number,
  maxRetries: number,
): Promise<Error | null> {
  const { status } = response;
  // INVARIANT quota-429-aborts: never retried.
  if (status === 429)
    return new QuotaExhaustedError(`429 on ${shownPath(path)}`, await httpDetail(path, response));
  if (status === 404)
    return new NotFoundError(`404 on ${shownPath(path)}`, await httpDetail(path, response));
  // INVARIANT retry-only-5xx-gateway: 502/503/504, max 3, backoff + jitter, Retry-After honoured.
  if (!RETRYABLE.has(status) || attempt >= maxRetries)
    return new UpstreamError(status, await httpDetail(path, response));
  return null;
}

/** A call's own timeout and retry count, else the adapter's. */
const withDefaults = (o: CallOptions) => ({
  timeoutMs: o.timeoutMs ?? TIMEOUT_MS,
  maxRetries: o.maxRetries ?? MAX_RETRIES,
});

async function request(
  path: string,
  onAttempt: OnAttempt | undefined,
  signal: AbortSignal | undefined,
  options: CallOptions = {},
): Promise<Response> {
  const { timeoutMs, maxRetries } = withDefaults(options);
  const env = getSourceEnv();
  const headers = {
    Authorization: `Bearer ${options.apiKey ?? env.LAP_API_KEY}`,
    "User-Agent": USER_AGENT,
    Accept: "application/json",
  };
  let previous: number | null = null;
  for (let attempt = 0; ; attempt++) {
    // INVARIANT calls.max-upstream: every attempt is reported before it is sent, retries included.
    onAttempt?.(attempt, previous);
    let response: Response;
    try {
      response = await limited(() =>
        fetch(`${env.LAP_API_BASE_URL}${path}`, {
          headers,
          signal: signal
            ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)])
            : AbortSignal.timeout(timeoutMs),
        }),
      );
    } catch (e) {
      // The caller's signal (the run deadline) ends the call on purpose; anything else got no answer.
      if (signal?.aborted) throw e;
      throw new RequestError(e, noAnswerDetail(path, e, timeoutMs));
    }
    // Branch on status only: statusText is empty over HTTP/2 on Node 26 (plan §11.4).
    if (response.status >= 200 && response.status < 300) return response;
    const error = await answerError(path, response, attempt, maxRetries);
    if (error) throw error;
    await response.body?.cancel();
    previous = response.status;
    await sleep(retryDelayMs(attempt, response.headers.get("retry-after")), signal);
  }
}

export async function fetchAlliance(
  id: UnionId,
  onAttempt?: OnAttempt,
  signal?: AbortSignal,
  options?: CallOptions,
): Promise<AllianceSnapshotInput> {
  // D64: a live game lookup, not the API's cached copy. Its cache keeps a copy up to 60 minutes, past
  // our 20-minute freshness rule; a live read costs the same request and takes about 1-2 s.
  // D133: "Get today's details" asks for the cached copy (`fresh: false`).
  const query = options?.fresh === false ? "" : "?fresh=1";
  const response = await request(`/alliances/${id}${query}`, onAttempt, signal, options);
  const { data, raw } = await readBody(response, allianceSchema, "v1.schema");
  return toSnapshotInput(data, {
    cached: data.cached,
    quota: data.quota,
    raw,
    sid: data.sid ?? null,
  });
}

/**
 * The KvK opponent's Start read (D152): one alliance of another server by its tag, a live lookup (D64). The tag
 * is one path segment: encoded, and the caller has refused one of dots only (`..` would leave the segment).
 */
export async function fetchAllianceByTag(
  server: number,
  tag: string,
  onAttempt?: OnAttempt,
  signal?: AbortSignal,
  options?: CallOptions,
): Promise<AllianceSnapshotInput> {
  const path = `/alliances/${server}/${encodeURIComponent(tag)}?fresh=1`;
  const response = await request(path, onAttempt, signal, options);
  const { data, raw } = await readBody(response, allianceSchema, "v1.schema");
  return toSnapshotInput(data, {
    cached: data.cached,
    quota: data.quota,
    raw,
    sid: data.sid ?? null,
  });
}

export async function fetchQuota(
  onAttempt?: OnAttempt,
  signal?: AbortSignal,
  options?: CallOptions,
): Promise<Quota> {
  const response = await request("/quota", onAttempt, signal, options);
  const { data } = await readBody(response, quotaResponseSchema, "v1.schema");
  return data.quota;
}

export async function fetchPlayer(
  uid: number,
  onAttempt?: OnAttempt,
  signal?: AbortSignal,
  options?: CallOptions,
): Promise<PlayerSquadsInput> {
  // D117: no `fresh`: the tracker's cached copy is enough for squads, and the maintainer's game account
  // makes no live read for it. The copy is often about a day old (issue 971): its time is `copyTimeOf`.
  const response = await request(`/players/${uid}`, onAttempt, signal, options);
  const { data, raw } = await readBody(response, playerSchema, "v1.schema");
  return toPlayerSquads(data, raw);
}

const asJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

/**
 * Issue 789's one-off discovery (D5, amendment 2026-11-28): GET one path once, with no retry, on LAP_API_KEY.
 * Its status and its body as JSON; an error answer's body is the start its detail keeps (D61). No answer, or
 * the caller's signal, throws. Removed with lib/api-probe.ts.
 */
export async function probePath(
  path: string,
  onAttempt?: OnAttempt,
  signal?: AbortSignal,
): Promise<ProbeAnswer> {
  try {
    const response = await request(path, onAttempt, signal, { maxRetries: 0 });
    const text = await response.text();
    return { status: response.status, body: asJson(text), chars: text.length };
  } catch (e) {
    const answered =
      e instanceof QuotaExhaustedError || e instanceof NotFoundError || e instanceof UpstreamError;
    const detail = answered ? e.detail : undefined;
    if (detail?.status === undefined) throw e;
    return { status: detail.status, body: asJson(detail.body ?? ""), chars: null };
  }
}
