import { afterEach, describe, expect, it, vi } from "vitest";

import { MAX_UPSTREAM_CALLS, RUN_DEADLINE_MS, runSnapshot } from "./collector";
import {
  ago,
  BOARD_EXTRA,
  EVENT_ID,
  fakeInternal,
  fakeV1,
  IDS,
  LABELS,
  makeDeps,
  minutes,
  roster,
  rowsOf,
  T0,
} from "./collector.test-helpers";
import { NotLiveError, QuotaExhaustedError, UpstreamError } from "./sources/types";

const fresh = (id: number) => roster(id, ago(T0, minutes(2)));
const [FIRST, SECOND] = IDS as [number, number];

describe("runSnapshot", () => {
  it("completes with every roster fresh, one quota call plus one call per alliance", async () => {
    const v1 = fakeV1((id) =>
      roster(id, ago(T0, minutes(2)), {
        quota: { limit: 1000, used: 100 + (id % 7), remaining: 900 - (id % 7) },
      }),
    );
    const { deps, repo } = makeDeps(v1, fakeInternal(), []);

    const summary = await runSnapshot(EVENT_ID, "before", deps);

    expect(summary).toMatchObject({ status: "complete", callsUsed: IDS.length + 1, error: null });
    expect(summary.quotaRemainingAfter).toBe(Math.min(...IDS.map((id) => 900 - (id % 7))));
    expect(repo.tables.events.get(EVENT_ID)?.allianceIds).toEqual(IDS);
    const stored = repo.tables.rows.get(summary.snapshotId) ?? [];
    expect(stored).toHaveLength(IDS.length);
    const first = stored.find((r) => r.row.unionId === FIRST);
    expect(first?.row).toMatchObject({
      source: "v1",
      isFresh: true,
      totalKills: 300,
      totalPower: 6_000_000,
      powerBoard: 5_000_000,
      killsBoard: 700,
    });
    expect(first?.members).toHaveLength(3);
    expect(first?.row.raw).toEqual({
      union_id: FIRST,
      // The full answer (D170): nothing is left out.
      bulletin: "free text",
      declaration: "free text",
      badge_url: "u",
      server_badge_url: "u",
      quota: {},
      members: [{ uid: 1, avatar_url: "u", frame_url: "u", x: 1 }],
    });
    expect(repo.tables.boardAnswers).toMatchObject([
      { server: 325, rawJson: { unknown_board_field: "kept" } },
    ]);
    expect(repo.tables.snapshots[0]?.result?.boardPulledAt).toEqual(ago(T0, minutes(240)));
    expect(repo.tables.snapshots[0]?.result?.quotaRemainingBefore).toBe(1000);
  });

  it("keeps its outcome when the ranks board's full answer cannot be stored (D170)", async () => {
    const { deps, repo } = makeDeps(fakeV1(fresh));
    repo.storeBoardAnswer = async () => {
      // The outcome is written before the answer.
      expect(repo.tables.snapshots[0]?.status).toBe("complete");
      throw new Error("ranks_board_reads.write_failed Error 22P05");
    };
    expect((await runSnapshot(EVENT_ID, "before", deps)).status).toBe("complete");
  });

  it("marks the snapshot partial and names the alliance when its roster updated_at is old", async () => {
    const v1 = fakeV1((id) => (id === SECOND ? roster(id, ago(T0, minutes(45))) : fresh(id)));
    const { deps } = makeDeps(v1);

    const summary = await runSnapshot(EVENT_ID, "before", deps);

    expect(summary.status).toBe("partial");
    expect(summary.stale).toEqual([{ unionId: SECOND, tag: `T${SECOND % 1000}` }]);
  });

  it("stores the internal live roster with source internal when v1 fails", async () => {
    const v1 = fakeV1((id) => (id === FIRST ? new UpstreamError(503) : fresh(id)));
    const internal = fakeInternal(fresh);
    const { deps, repo } = makeDeps(v1, internal);

    const summary = await runSnapshot(EVENT_ID, "before", deps);

    expect(internal.calls).toEqual([FIRST]);
    const row = rowsOf(repo, summary.snapshotId).find((r) => r.unionId === FIRST);
    expect(row).toMatchObject({ source: "internal", error: null, isFresh: true, totalKills: 300 });
    expect(summary.status).toBe("complete");
  });

  it("stores a row with the error and no members when v1 fails and internal is a stub", async () => {
    const v1 = fakeV1((id) => (id === FIRST ? new UpstreamError(503) : fresh(id)));
    const internal = fakeInternal(() => new NotLiveError("stub"));
    const { deps, repo } = makeDeps(v1, internal);

    const summary = await runSnapshot(EVENT_ID, "before", deps);

    const stored = (repo.tables.rows.get(summary.snapshotId) ?? []).find(
      (r) => r.row.unionId === FIRST,
    );
    expect(stored?.row).toMatchObject({
      error: "v1 http 503; internal not live",
      isFresh: false,
      totalPower: null,
    });
    expect(stored?.members).toEqual([]);
    expect(summary.status).toBe("partial");
    expect(summary.failed).toEqual([
      { unionId: FIRST, tag: LABELS.get(FIRST)?.tag, error: "v1 http 503; internal not live" },
    ]);
  });

  it("stops on a 429 mid-run and finishes partial with the rows collected so far", async () => {
    const v1 = fakeV1((id, call) => (call === 8 ? new QuotaExhaustedError("429") : fresh(id)));
    const internal = fakeInternal(fresh);
    const { deps, repo } = makeDeps(v1, internal);

    const summary = await runSnapshot(EVENT_ID, "before", deps);

    const rows = rowsOf(repo, summary.snapshotId);
    expect(summary).toMatchObject({ status: "partial", error: "quota exhausted (429)" });
    expect(rows).toHaveLength(v1.calls.length - 1);
    expect(v1.calls.length).toBeLessThan(IDS.length);
    expect(internal.calls).toEqual([]);
    const missing = IDS.filter((id) => !rows.some((r) => r.unionId === id));
    expect(missing.length).toBeGreaterThan(0);
    expect(summary.stale).toEqual([]);
    expect(summary.failed).toEqual(
      missing.map((id) => ({
        unionId: id,
        tag: LABELS.get(id)?.tag,
        error: "not fetched: quota exhausted (429)",
      })),
    );
  });

  it("reads the board's top 20 by might in a BEFORE when no tracked set exists yet (D133)", async () => {
    const v1 = fakeV1(fresh);
    // The board lists IDS first, then BOARD_EXTRA, but BOARD_EXTRA has the most might and IDS' last three
    // the least: the top 20 are not the board's first 20 entries.
    const internal = fakeInternal();
    const ranks = internal.fetchRanks.bind(internal);
    internal.fetchRanks = async (server) => {
      const board = await ranks(server);
      const might = (id: number, i: number) =>
        BOARD_EXTRA.includes(id) ? 9_000_000 + id : 5_000_000 - i;
      return {
        ...board,
        power: new Map([...board.power.keys()].map((id, i) => [id, might(id, i)])),
      };
    };
    const { deps, repo } = makeDeps(v1, internal, []);
    repo.trackedAllianceIds = async () => [];

    await runSnapshot(EVENT_ID, "before", deps);

    const top = [...BOARD_EXTRA].reverse().concat(IDS.slice(0, IDS.length - BOARD_EXTRA.length));
    expect(repo.tables.events.get(EVENT_ID)?.allianceIds).toEqual(top);
    expect([...v1.calls].sort()).toEqual([...top].sort());
  });

  it("fails an AFTER run on an event with no alliance list without a quota call", async () => {
    const v1 = fakeV1(fresh);
    const { deps, repo } = makeDeps(v1, fakeInternal(), []);

    const summary = await runSnapshot(EVENT_ID, "after", deps);

    expect(summary).toMatchObject({
      status: "failed",
      callsUsed: 0,
      error: "no alliance list on the event: BEFORE has not run",
    });
    expect(v1.calls).toEqual([]);
    expect(repo.tables.snapshots[0]?.result?.error).toBe(
      "no alliance list on the event: BEFORE has not run",
    );
  });

  it("aborts at MAX_UPSTREAM_CALLS even when every call succeeds", async () => {
    const many = Array.from({ length: 150 }, (_, i) => 70_000_000 + i);
    const v1 = fakeV1(fresh);
    const { deps, repo } = makeDeps(v1, fakeInternal(), many);

    const summary = await runSnapshot(EVENT_ID, "after", deps);

    expect(summary.callsUsed).toBe(MAX_UPSTREAM_CALLS);
    expect(v1.calls).toHaveLength(MAX_UPSTREAM_CALLS - 1);
    expect(rowsOf(repo, summary.snapshotId)).toHaveLength(MAX_UPSTREAM_CALLS - 1);
    expect(summary).toMatchObject({ status: "failed", error: "MAX_UPSTREAM_CALLS reached" });
  });

  it("leaves the snapshot running when an unexpected error is thrown", async () => {
    const { deps, repo } = makeDeps(fakeV1(fresh));
    repo.insertAllianceRow = async () => {
      throw new Error("db down");
    };

    await expect(runSnapshot(EVENT_ID, "before", deps)).rejects.toThrow("db down");

    expect(await repo.findSnapshot(EVENT_ID, "before")).toMatchObject({ status: "running" });
  });

  it("cuts the other reads when a worker throws, so no row lands after the run rejected", async () => {
    let release = () => {};
    const v1 = fakeV1(fresh);
    v1.fetchAlliance = async (id, onAttempt, signal) => {
      onAttempt?.(0);
      v1.calls.push(id);
      if (id !== SECOND) return fresh(id);
      // A read still in flight when FIRST's insert throws: it answers after the run rejected.
      return new Promise((resolve, reject) => {
        release = () => resolve(fresh(id));
        signal?.addEventListener("abort", () => reject(signal.reason));
      });
    };
    const { deps, repo } = makeDeps(v1);
    const insert = repo.insertAllianceRow;
    repo.insertAllianceRow = async (snapshotId, row, members) => {
      if (row.unionId === FIRST) throw new Error("db down");
      return insert(snapshotId, row, members);
    };

    await expect(runSnapshot(EVENT_ID, "before", deps)).rejects.toThrow("db down");
    const before = (await repo.findSnapshot(EVENT_ID, "before"))?.id ?? 0;
    release();
    await new Promise((resolve) => setImmediate(resolve));

    expect(rowsOf(repo, before).map((r) => r.unionId)).not.toContain(SECOND);
  });

  it("writes one v1.fetch line per /v1 call with its status, cache flag and duration, and the upstream detail of a failure", async () => {
    const detail = { path: `/alliances/${FIRST}`, status: 503, body: "upstream busy" };
    const v1 = fakeV1((id) => (id === FIRST ? new UpstreamError(503, detail) : fresh(id)));
    const lines: { code: string; data: Record<string, unknown> }[] = [];
    const { deps } = makeDeps(v1);
    const record = async (code: string, data: Record<string, unknown> = {}) => {
      lines.push({ code, data });
    };

    const summary = await runSnapshot(EVENT_ID, "before", {
      ...deps,
      logger: { info: record, warn: record, error: record },
    });

    const fetches = lines.filter((l) => l.code === "v1.fetch");
    expect(fetches).toHaveLength(summary.callsUsed);
    expect(fetches.filter((l) => l.data.endpoint === "quota")).toHaveLength(1);
    expect(fetches.find((l) => l.data.union_id === FIRST)?.data).toMatchObject({
      endpoint: "alliance",
      http_status: 503,
      error: "http 503",
      detail,
    });
    expect(fetches.find((l) => l.data.union_id === SECOND)?.data).toEqual({
      endpoint: "alliance",
      union_id: SECOND,
      http_status: 200,
      cached: false,
      duration_ms: 0,
      quota_remaining: 900,
    });
  });

  it("writes the status that caused each retry on its v1.retry line", async () => {
    const v1 = fakeV1(fresh);
    const fetchAlliance = v1.fetchAlliance;
    v1.fetchAlliance = async (id, onAttempt, signal) => {
      if (id === FIRST) onAttempt?.(1, 503);
      return fetchAlliance(id, onAttempt, signal);
    };
    const retries: Record<string, unknown>[] = [];
    const { deps } = makeDeps(v1);
    deps.logger = {
      ...deps.logger,
      warn: async (code, data = {}) => void (code === "v1.retry" && retries.push(data)),
    };

    await runSnapshot(EVENT_ID, "before", deps);

    expect(retries).toEqual([{ union_id: FIRST, retry_n: 1, http_status: 503 }]);
  });

  it("counts the /v1 attempts after the last quota-bearing response as unseen", async () => {
    // One alliance, so the tail is sequential: the quota check is the last response with a quota
    // object, then 3 attempts fail with a 503 (no quota) and the internal fallback fills the row.
    const v1 = fakeV1(fresh);
    v1.fetchAlliance = async (_id, onAttempt) => {
      for (let n = 0; n < 3; n++) onAttempt?.(n);
      throw new UpstreamError(503);
    };
    const { deps, repo } = makeDeps(v1, fakeInternal(fresh), [FIRST]);

    const summary = await runSnapshot(EVENT_ID, "after", deps);

    expect(summary).toMatchObject({ status: "complete", callsUsed: 4 });
    expect(repo.tables.snapshots[0]?.result).toMatchObject({
      quotaRemainingBefore: 1000,
      quotaRemainingAfter: 1000,
      quotaUnseenCalls: 3,
    });
  });
});

describe("runSnapshot deadline", () => {
  afterEach(() => vi.useRealTimers());

  const hangingV1 = () => {
    const v1 = fakeV1(fresh);
    v1.fetchAlliance = async (id, onAttempt) => {
      onAttempt?.(0);
      v1.calls.push(id);
      return new Promise(() => {});
    };
    return v1;
  };

  it("closes partial at the deadline when every read hangs, counting calls and naming every alliance", async () => {
    vi.useFakeTimers({ now: T0 });
    const v1 = hangingV1();
    const { deps, repo } = makeDeps(v1);
    // The fake timers' clock, started at T0: it moves as the test advances the timers.
    deps.now = () => vi.getMockedSystemTime() ?? T0;
    const lines: string[] = [];
    deps.logger = { ...deps.logger, warn: async (code) => void lines.push(code) };

    const run = runSnapshot(EVENT_ID, "before", deps);
    await vi.advanceTimersByTimeAsync(RUN_DEADLINE_MS + 1_000);
    const summary = await run;

    expect(summary).toMatchObject({ status: "partial", error: "deadline", callsUsed: 5 });
    expect(summary.durationMs).toBeLessThanOrEqual(RUN_DEADLINE_MS + 1_000);
    expect(summary.durationMs).toBeGreaterThanOrEqual(RUN_DEADLINE_MS);
    expect(summary.failed.map((f) => f.error)).toEqual(IDS.map(() => "not fetched: deadline"));
    expect(summary.failed.map((f) => f.unionId)).toEqual(IDS);
    expect(rowsOf(repo, summary.snapshotId)).toEqual([]);
    expect(lines.filter((c) => c === "run.deadline")).toHaveLength(1);
  });

  it("leaves a run that finishes in time unchanged", async () => {
    vi.useFakeTimers({ now: T0 });
    const { deps } = makeDeps(fakeV1((id) => roster(id, ago(T0, minutes(2)))));
    // The fake timers' clock, started at T0: it moves as the test advances the timers.
    deps.now = () => vi.getMockedSystemTime() ?? T0;

    const summary = await runSnapshot(EVENT_ID, "before", deps);
    await vi.advanceTimersByTimeAsync(RUN_DEADLINE_MS * 2);

    expect(summary).toMatchObject({ status: "complete", callsUsed: IDS.length + 1, error: null });
    expect(summary.failed).toEqual([]);
  });
});
