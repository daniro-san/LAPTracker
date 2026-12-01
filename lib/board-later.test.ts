// The ranks board's write after the response (D170), outside a Next request, where it starts at once. Fake
// connections only.
import { afterEach, describe, expect, it, vi } from "vitest";

import { BOARD_WRITE_MS, boardKeeper } from "./board-later";
import type { Db, PoolSize } from "./db";
import { NOTIFY_CAP_MS } from "./run";

const ANSWER = { server: 325, readAt: new Date(0), rawJson: { nick: "Wren" } };

/** The keeper over a connection whose insert and close answer as given; what it opened, closed and logged. */
function keeper(insert: () => Promise<unknown>, close: () => Promise<void>) {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const sizes: (PoolSize | undefined)[] = [];
  const closing = vi.fn(close);
  const openDb = (size?: PoolSize) => {
    sizes.push(size);
    return { db: { insert: () => ({ values: insert }) } as unknown as Db, close: closing };
  };
  return { keep: boardKeeper({ openDb }), sizes, closing, warn };
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("the ranks board's write (D170)", () => {
  it("ends at its cap when neither the insert nor its Pool answers, and inside the function's 120 s", async () => {
    vi.useFakeTimers();
    const never = new Promise<never>(() => {});
    const { keep, sizes, warn } = keeper(
      () => never,
      () => never,
    );
    keep(ANSWER);
    await vi.advanceTimersByTimeAsync(BOARD_WRITE_MS - 1);
    expect(warn).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(warn.mock.calls).toEqual([
      ["board.write_failed", { code: "TimeoutError", db_code: "unknown" }],
    ]);
    expect(NOTIFY_CAP_MS + BOARD_WRITE_MS).toBeLessThan(120_000);
    // The driver's own limits end first, so a stalled query's Pool can close.
    const { connectionTimeoutMillis = Infinity, query_timeout = Infinity } = sizes[0] ?? {};
    expect(connectionTimeoutMillis + query_timeout).toBeLessThan(BOARD_WRITE_MS);
  });

  it.each([
    ["a missing table", Object.assign(new Error("no relation"), { code: "42P01" }), null, "42P01"],
    ["a lost connection", new Error("Connection terminated unexpectedly"), null, "connection"],
    ["the pool", null, new Error("Connection terminated: Wren"), "connection"],
  ])(
    "closes its connection and logs the class and the database's code only, after %s (issue 943)",
    async (_name, cause, closeError, dbCode) => {
      // Drizzle's error quotes the row; the pool's own error never goes through codeOnly.
      const { keep, closing, warn } = keeper(
        () =>
          cause
            ? Promise.reject(
                new Error(`Failed query\nparams: ${JSON.stringify(ANSWER)}`, { cause }),
              )
            : Promise.resolve(),
        () => (closeError ? Promise.reject(closeError) : Promise.resolve()),
      );
      expect(() => keep(ANSWER)).not.toThrow();
      await vi.waitFor(() => expect(warn).toHaveBeenCalled());
      expect(closing).toHaveBeenCalledOnce();
      expect(warn.mock.calls).toEqual([["board.write_failed", { code: "Error", db_code: dbCode }]]);
      expect(JSON.stringify(warn.mock.calls)).not.toMatch(/Wren|nick/);
    },
  );
});
