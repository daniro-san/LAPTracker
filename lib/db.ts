// Database connection. A Pool (WebSocket) rather than neon-http, because an alliance row and its
// members are written in one transaction. Open per run and close it in `finally` (serverless).
import { Pool, type PoolClient } from "@neondatabase/serverless";
import { sql, type SQL } from "drizzle-orm";
import {
  drizzle,
  NeonSession,
  NeonTransaction,
  type NeonDatabase,
} from "drizzle-orm/neon-serverless";

import { getEnv } from "./env";
// A failed query throws a QueryError (D115): replaced before the first query.
import "./query-errors";
import * as schema from "./schema";

export type Db = NeonDatabase<typeof schema>;

/** What Drizzle's transaction reads from its session; private in its types. */
interface SessionParts {
  client: unknown;
  dialect: ConstructorParameters<typeof NeonSession>[1];
  schema: ConstructorParameters<typeof NeonSession>[2];
  options: ConstructorParameters<typeof NeonSession>[3];
}

/** On the prototype once replaced: a bundle or a hot reload that loads this module again leaves it. */
const REPLACED = Symbol.for("laptracker.pool-transaction");

/**
 * Drizzle's transaction on a Pool (drizzle-orm 0.45.4, pinned in lib/db.test.ts), without its two faults (issue
 * 961). A failed `begin` left the client lent out, so `close()` waited for it forever: here everything after
 * `connect()` is inside the `try`, so the client is always given back. A failed `rollback` replaced the error
 * that caused it, so a lost claim (409, 204) answered as a crash and an outage could be missed: here the first
 * error is thrown. A client whose `begin` or `rollback` failed is destroyed, never lent again.
 */
function replacePoolTransaction(): void {
  const prototype = NeonSession.prototype as typeof NeonSession.prototype & { [REPLACED]?: true };
  if (prototype[REPLACED]) return;
  prototype[REPLACED] = true;
  const poolTransaction = prototype.transaction;
  prototype.transaction = async function (this: unknown, work, config = {}) {
    const { client: pool, dialect, schema: relations, options } = this as SessionParts;
    if (!(pool instanceof Pool)) return poolTransaction.call(this, work, config);
    const client = await pool.connect();
    let broken = false;
    try {
      const tx = new NeonTransaction(
        dialect,
        new NeonSession(client, dialect, relations, options),
        relations,
      );
      const mode = (
        tx as unknown as { getTransactionConfigSQL: (c: typeof config) => SQL }
      ).getTransactionConfigSQL(config);
      await tx.execute(sql`begin ${mode}`).catch((error: unknown) => {
        broken = true;
        throw error;
      });
      try {
        const result = await work(tx);
        await tx.execute(sql`commit`);
        return result;
      } catch (error) {
        await tx.execute(sql`rollback`).catch(() => (broken = true));
        throw error;
      }
    } finally {
      client.release(broken);
    }
  } as typeof poolTransaction;
}

replacePoolTransaction();

/** A Pool's size, how long an idle connection stays open, how long a query waits for a connection and how
 * long it may run; the driver's defaults (10, 10 s, no limit, no limit) otherwise. */
export type PoolSize = {
  max?: number;
  idleTimeoutMillis?: number;
  connectionTimeoutMillis?: number;
  query_timeout?: number;
};

export function openDb(
  url: string = getEnv().DATABASE_URL,
  size?: PoolSize,
): {
  db: Db;
  close: () => Promise<void>;
} {
  const pool = new Pool({ connectionString: url, ...size });
  // An idle connection that fails (Neon drops the WebSocket) is emitted on the Pool. Unheard, Node throws
  // it as an uncaught exception and the instance ends every request it serves. A code only, no message.
  pool.on("error", () => console.info(JSON.stringify({ code: "db.pool.idle_error" })));
  // The same for a connection in use, where the Pool does not listen: the server ends a transaction that is
  // idle too long (lib/repo/claim.ts). The query under way, or the next one, still fails, so nothing is hidden.
  pool.on("connect", (client: PoolClient) =>
    client.on("error", () => console.info(JSON.stringify({ code: "db.client_error" }))),
  );
  return { db: drizzle({ client: pool, schema }), close: () => pool.end() };
}
