// Our server's ranks board in full (D170), stored after the response (`after`) on a connection of its own, as
// lib/squads-tick.ts does: no run, cache clear, message or response waits for this write or for its Pool.
import { after } from "next/server";

import type { AppContext } from "./app-context";
import { type BoardAnswer, storeBoardAnswer } from "./repo/alliances";
import { writeFailureCode } from "./repo/write-failed";
import { describe } from "./upstream-errors";

/** Takes a board's answer as soon as it is accepted; never throws and never waits. */
export type KeepBoard = (answer: BoardAnswer) => void;

/**
 * All one board's write may take. It ends inside the 5 s between a run's answer (NOTIFY_CAP_MS, 115 s) and
 * the function's 120 s. Next runs the `after` tasks side by side, but clears the caches they ask for only
 * when all of them have ended, so this one must always end.
 */
export const BOARD_WRITE_MS = 4_000;
/** The driver's own limits end a stalled connection or query, so its Pool can close. */
const POOL = { max: 1, connectionTimeoutMillis: 1_500, query_timeout: 2_000 };

async function store(ctx: Pick<AppContext, "openDb">, answer: BoardAnswer): Promise<void> {
  const write = async () => {
    const { db, close } = ctx.openDb(POOL);
    try {
      await storeBoardAnswer(db, answer);
    } finally {
      await close();
    }
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const cap = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(reject, BOARD_WRITE_MS, new DOMException("cut", "TimeoutError"));
  });
  try {
    await Promise.race([write(), cap]);
  } catch (e) {
    // The error's class and its Postgres code or `connection` only, never its message (issue 943). A cut
    // write may still be stored.
    console.warn("board.write_failed", { code: describe(e), db_code: writeFailureCode(e) });
  } finally {
    clearTimeout(timer);
  }
}

/** Called inside the request, so a read that throws later still keeps its board. Outside one (a test), the
 * write starts at once. */
export const boardKeeper =
  (ctx: Pick<AppContext, "openDb">): KeepBoard =>
  (answer) => {
    const run = () => store(ctx, answer);
    try {
      after(run);
    } catch {
      void run();
    }
  };
