import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  headersOf,
  mockFetch,
  readFixture,
  respond,
  stubSourceEnv,
  v1AllianceFixtures,
} from "./test-helpers";
import {
  NotFoundError,
  QuotaExhaustedError,
  RequestError,
  SchemaError,
  UpstreamError,
} from "./types";
import { fetchAlliance, fetchQuota, probePath } from "./v1";

const OGS = "v1-20261104T155902Z/alliance-67111155.json";
const AFR = "v1-ids/67111040.json";
/** Recorded 2026-11-16 with `?fresh=1`: one member has `rank_code: null`. */
const OGS_NULL_RANK = "v1-20261116T105019Z/alliance-67111155.json";
const gateway = (status: number, headers: Record<string, string> = {}) =>
  respond(`error code: ${status}`, status, headers);

type RawMember = { kills: number | null };

beforeEach(() => {
  stubSourceEnv();
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("v1.fetchAlliance parsing", () => {
  it("parses every recorded /v1 body with totalKills equal to the member sum, nulls as 0", async () => {
    const files = v1AllianceFixtures();
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const body = readFixture(file);
      const raw = JSON.parse(body) as { members: RawMember[]; power: number; union_id: number };
      mockFetch(respond(body));
      const a = await fetchAlliance(raw.union_id);
      expect(a.unionId).toBe(raw.union_id);
      expect(a.totalKills).toBe(a.members.reduce((t, m) => t + (m.kills ?? 0), 0));
      expect(a.totalPower).toBe(raw.power);
      expect(a.listed).toBe(raw.members.length);
      expect(a.raw).toEqual(raw);
    }
  });

  it("keeps fields no schema knows, and replaces only the characters jsonb refuses (D170)", async () => {
    const body = JSON.parse(readFixture(OGS)) as Record<string, unknown>;
    // A NUL, and half of an emoji; a whole emoji stays.
    mockFetch(respond(JSON.stringify({ ...body, future: ["a\0b", "c\ud83d", "\u{1F600}"] })));
    const a = await fetchAlliance(67111155);
    expect(a.raw).toEqual({ ...body, future: ["a\uFFFDb", "c\uFFFD", "\u{1F600}"] });
  });

  it("keeps a null kills value on the member row (AFR)", async () => {
    mockFetch(respond(readFixture(AFR)));
    const a = await fetchAlliance(67111040);
    expect(a.members.find((m) => m.uid === 465317781829)?.kills).toBeNull();
    expect(a.totalKills).toBeGreaterThan(0);
  });

  it("keeps each member's rank_code and rank_label, and null when the body sends none", async () => {
    const body = JSON.parse(readFixture(OGS)) as { members: Record<string, unknown>[] };
    const [first, second] = body.members as [Record<string, unknown>, Record<string, unknown>];
    delete second.rank_code;
    delete second.rank_label;
    mockFetch(respond(JSON.stringify(body)));
    const a = await fetchAlliance(67111155);
    expect(a.members[0]).toMatchObject({ rankCode: first.rank_code, rankLabel: first.rank_label });
    expect(a.members[1]).toMatchObject({ rankCode: null, rankLabel: null });
    expect(a.members.some((m) => m.rankCode === 105 && m.rankLabel === "R5")).toBe(true);
  });

  it("keeps the read but leaves out a member with an empty rank, and a null photo or frame fails nothing (issue 481)", async () => {
    const body = JSON.parse(readFixture(OGS_NULL_RANK)) as { members: Record<string, unknown>[] };
    const unlisted = body.members.find((m) => m.rank_code === null && m.rank_label === "");
    expect(unlisted).toBeDefined();
    Object.assign(body.members[0] ?? {}, { avatar_url: null, frame_url: null, rank_label: null });
    mockFetch(respond(JSON.stringify(body)));
    const a = await fetchAlliance(67111155);
    expect(a.members).toHaveLength(body.members.length - 1);
    expect(a.members.some((m) => m.uid === unlisted?.uid)).toBe(false);
    expect(a.listed).toBe(body.members.length);
    expect(a.raw).toEqual(body);
    expect(a.members[0]).toMatchObject({ avatarUrl: null, frameId: null, rankLabel: null });
  });

  it("keeps only each member's frame id from frame_url, and null when it is missing or not a frame file (D65)", async () => {
    const body = JSON.parse(readFixture(OGS)) as { members: Record<string, unknown>[] };
    const [first, second, third] = body.members as Record<string, unknown>[];
    expect(first?.frame_url).toMatch(/^\/static\/frames\/frame_\d+\.png$/);
    delete second?.frame_url;
    if (third) third.frame_url = "https://elsewhere.test/static/frames/frame_5001.png";
    mockFetch(respond(JSON.stringify(body)));
    const a = await fetchAlliance(67111155);
    expect(a.members[0]?.frameId).toBe(Number(/(\d+)\.png$/.exec(String(first?.frame_url))?.[1]));
    expect(a.members[1]?.frameId).toBeNull();
    expect(a.members[2]?.frameId).toBeNull();
  });

  it("parses cached, sourceUpdatedAt, rank, level and quota from the alliance body", async () => {
    mockFetch(respond(readFixture(OGS)));
    const a = await fetchAlliance(67111155);
    expect(a).toMatchObject({ tag: "OGs", name: "OldGrandmas", cached: false, serverRank: 2 });
    expect(a.sourceUpdatedAt?.toISOString()).toMatch(/^2026-11-04T15:59:0/);
    expect(a.quota).toEqual({ limit: 1000, used: 6, remaining: 994 });

    const cachedBody = readFixture(OGS).replace('"cached":false', '"cached":true');
    mockFetch(respond(cachedBody));
    expect((await fetchAlliance(67111155)).cached).toBe(true);
  });

  it("reads the alliance capacity, and keeps null when the body has none", async () => {
    mockFetch(respond(readFixture(OGS)));
    expect((await fetchAlliance(67111155)).capacity).toBe(100);
    mockFetch(respond(readFixture(OGS).replace('"capacity":100,', "")));
    expect((await fetchAlliance(67111155)).capacity).toBeNull();
  });

  it("throws SchemaError v1.schema with the path when a read field is renamed", async () => {
    mockFetch(respond(readFixture(OGS).replaceAll('"nick_name"', '"nickname"')));
    const error = await fetchAlliance(67111155).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(SchemaError);
    expect(error).toMatchObject({ code: "v1.schema" });
    expect((error as SchemaError).paths[0]).toBe("members.0.nick_name");
  });
});

describe("v1.fetchQuota", () => {
  it("parses the quota object of /v1/quota", async () => {
    const mock = mockFetch(respond(readFixture("v1-20261104T154755Z/quota-before.json")));
    expect(await fetchQuota()).toEqual({ limit: 1000, used: 1, remaining: 999 });
    expect(String(mock.mock.calls[0]?.[0])).toBe("https://v1.test/v1/quota");
  });
});

describe("v1 requests", () => {
  it("asks for a live game lookup (fresh=1) on every alliance read, retries included, never on the quota call (D64)", async () => {
    const mock = mockFetch(
      gateway(503),
      respond(readFixture(OGS)),
      respond('{"quota":{"limit":1000,"used":1,"remaining":999}}'),
    );
    const done = fetchAlliance(67111155);
    await vi.runAllTimersAsync();
    await done;
    await fetchQuota();
    expect(mock.mock.calls.map((c) => String(c[0]))).toEqual([
      "https://v1.test/v1/alliances/67111155?fresh=1",
      "https://v1.test/v1/alliances/67111155?fresh=1",
      "https://v1.test/v1/quota",
    ]);
  });

  it("sends Authorization and User-Agent on every attempt, retries included", async () => {
    const mock = mockFetch(gateway(503), respond(readFixture(OGS)));
    const done = fetchAlliance(67111155);
    await vi.runAllTimersAsync();
    await done;
    expect(mock).toHaveBeenCalledTimes(2);
    for (const call of [0, 1]) {
      expect(headersOf(mock, call).get("authorization")).toBe("Bearer lap_test-placeholder");
      expect(headersOf(mock, call).get("user-agent")).toBe(
        "laptracker/1.0 (+https://github.com/daniro-san/LAPTracker)",
      );
    }
    expect(String(mock.mock.calls[0]?.[0])).toBe("https://v1.test/v1/alliances/67111155?fresh=1");
  });

  it("retries 503 and 502 with 1 s then 2 s backoff and then succeeds", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const mock = mockFetch(gateway(503), gateway(502), respond(readFixture(OGS)));
    const done = fetchAlliance(67111155);
    await vi.advanceTimersByTimeAsync(999);
    expect(mock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(mock).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(2000);
    expect((await done).unionId).toBe(67111155);
    expect(mock).toHaveBeenCalledTimes(3);
  });

  it("waits the Retry-After seconds instead of the backoff", async () => {
    const mock = mockFetch(gateway(503, { "Retry-After": "7" }), respond(readFixture(OGS)));
    const done = fetchAlliance(67111155);
    await vi.advanceTimersByTimeAsync(6999);
    expect(mock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    await done;
    expect(mock).toHaveBeenCalledTimes(2);
  });

  it("gives up after 3 retries (4 attempts) with UpstreamError carrying the status", async () => {
    const mock = mockFetch(gateway(504), gateway(504), gateway(504), gateway(504), gateway(504));
    const done = fetchAlliance(67111155).catch((e: unknown) => e);
    await vi.runAllTimersAsync();
    const error = await done;
    expect(error).toBeInstanceOf(UpstreamError);
    expect(error).toMatchObject({ status: 504 });
    expect(mock).toHaveBeenCalledTimes(4);
  });

  it("reports every attempt to onAttempt before sending it, with the status that caused a retry, and sends nothing when it throws", async () => {
    const mock = mockFetch(gateway(502), respond(readFixture(OGS)));
    const attempts: [number, number | null][] = [];
    const done = fetchAlliance(67111155, (n, status) => attempts.push([n, status ?? null]));
    await vi.runAllTimersAsync();
    await done;
    expect(attempts).toEqual([
      [0, null],
      [1, 502],
    ]);
    expect(mock).toHaveBeenCalledTimes(2);

    const refused = fetchQuota(() => {
      throw new Error("cap");
    });
    await expect(refused).rejects.toThrow("cap");
    expect(mock).toHaveBeenCalledTimes(2);
  });

  it("keeps the path, the status, the useful headers and the body's start on the final error, with any key removed", async () => {
    const page = `<html>504 Gateway Time-out lap_${"k".repeat(24)} ${"y".repeat(2000)}</html>`;
    const answer = () =>
      respond(page, 504, { "cf-ray": "8a1b-GRU", "content-type": "text/html", "x-other": "x" });
    mockFetch(answer(), answer(), answer(), answer());
    const done = fetchAlliance(67111155).catch((e: unknown) => e);
    await vi.runAllTimersAsync();
    const { detail } = (await done) as UpstreamError;

    expect(detail).toMatchObject({
      path: "/alliances/67111155?fresh=1",
      status: 504,
      headers: { "cf-ray": "8a1b-GRU", "content-type": "text/html" },
    });
    expect(detail?.headers).not.toHaveProperty("x-other");
    expect(detail?.body?.startsWith("<html>504 Gateway Time-out [redacted] yyy")).toBe(true);
    expect(detail?.body?.length).toBeLessThanOrEqual(1000);
  });

  it("turns a call with no answer into an error that keeps its name, with the path and the timeout", async () => {
    const timeout = new DOMException("The operation was aborted due to timeout", "TimeoutError");
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(timeout)),
    );
    const error = await fetchAlliance(67111155).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(RequestError);
    expect(error).toMatchObject({
      name: "TimeoutError",
      detail: {
        path: "/alliances/67111155?fresh=1",
        timeoutMs: 30_000,
        cause: "TimeoutError: The operation was aborted due to timeout",
      },
    });
  });

  it("sends a signal that aborts with the caller's signal, on top of the per-call timeout", async () => {
    const mock = mockFetch(respond(readFixture(OGS)));
    const controller = new AbortController();
    await fetchAlliance(67111155, undefined, controller.signal);
    const sent = (mock.mock.calls[0]?.[1] as RequestInit).signal as AbortSignal;
    expect(sent.aborted).toBe(false);
    controller.abort();
    expect(sent.aborted).toBe(true);
  });

  it("stops waiting for a retry as soon as the caller's signal aborts, and sends no retry", async () => {
    const mock = mockFetch(gateway(503, { "Retry-After": "30" }), respond(readFixture(OGS)));
    const controller = new AbortController();
    const done = fetchAlliance(67111155, undefined, controller.signal).catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(1_000);

    controller.abort();
    await vi.advanceTimersByTimeAsync(0);
    const state = await Promise.race([done, Promise.resolve("waiting")]);

    expect(state).toMatchObject({ name: "AbortError" });
    expect(mock).toHaveBeenCalledTimes(1);
  });

  it("aborts on 429 with QuotaExhaustedError and no retry", async () => {
    const mock = mockFetch(respond("{}", 429), respond(readFixture(OGS)));
    await expect(fetchAlliance(67111155)).rejects.toBeInstanceOf(QuotaExhaustedError);
    expect(mock).toHaveBeenCalledTimes(1);
  });

  it("maps 404 to NotFoundError with no retry", async () => {
    const mock = mockFetch(respond('{"detail":"not found"}', 404));
    await expect(fetchAlliance(1)).rejects.toBeInstanceOf(NotFoundError);
    expect(mock).toHaveBeenCalledTimes(1);
  });

  it("decides on the status code, not statusText", async () => {
    // Over HTTP/2 statusText is empty; a non-2xx with statusText "OK" must still fail.
    mockFetch(new Response("{}", { status: 500, statusText: "OK" }));
    await expect(fetchAlliance(1)).rejects.toMatchObject({ status: 500 });
  });

  it("never has more than 4 requests in flight", async () => {
    let inFlight = 0;
    let peak = 0;
    const release: (() => void)[] = [];
    const body = readFixture(OGS);
    vi.stubGlobal(
      "fetch",
      vi.fn(() => {
        inFlight++;
        peak = Math.max(peak, inFlight);
        return new Promise<Response>((resolve) =>
          release.push(() => {
            inFlight--;
            resolve(respond(body));
          }),
        );
      }),
    );
    const all = Promise.all(Array.from({ length: 10 }, () => fetchAlliance(67111155)));
    while (release.length > 0 || inFlight > 0) {
      await vi.advanceTimersByTimeAsync(0);
      release.shift()?.();
    }
    expect((await all).length).toBe(10);
    expect(peak).toBe(4);
  });
});

// Issue 789's one-off discovery call; removed with lib/api-probe.ts.
describe("v1.probePath", () => {
  it("sends a 503 once and returns its status", async () => {
    const mock = mockFetch(gateway(503));
    expect(await probePath("/servers")).toMatchObject({ status: 503, chars: null });
    expect(mock).toHaveBeenCalledTimes(1);
  });

  it("returns the status of a 404, a 401 and a 429 with the body's start as JSON", async () => {
    for (const status of [404, 401, 429]) {
      mockFetch(respond(JSON.stringify({ error: "nope" }), status));
      expect(await probePath("/kvk")).toEqual({ status, body: { error: "nope" }, chars: null });
    }
  });

  it("returns no body for a 2xx that is not JSON, with its length", async () => {
    mockFetch(respond("<html>hi</html>"));
    expect(await probePath("/map")).toEqual({ status: 200, body: undefined, chars: 15 });
  });

  it("rethrows a call with no answer", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(new TypeError("fetch failed"))),
    );
    await expect(probePath("/events")).rejects.toBeInstanceOf(RequestError);
  });

  it("sends only the key, User-Agent and Accept: no Origin, Referer, cookie or credentials", async () => {
    const mock = mockFetch(respond("{}"));
    await probePath("/openapi.json");
    expect(String(mock.mock.calls[0]?.[0])).toBe("https://v1.test/v1/openapi.json");
    expect([...headersOf(mock, 0).keys()].toSorted()).toEqual([
      "accept",
      "authorization",
      "user-agent",
    ]);
    expect(Object.keys(mock.mock.calls[0]?.[1] ?? {}).toSorted()).toEqual(["headers", "signal"]);
  });
});
