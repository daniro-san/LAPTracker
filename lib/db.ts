// Database connection. A Pool (WebSocket) rather than neon-http, because an alliance row and its
// members are written in one transaction. Open per run and close it in `finally` (serverless).
import { Pool, type PoolClient } from "@neondatabase/serverless";
import { drizzle, type NeonDatabase } from "drizzle-orm/neon-serverless";

import { getEnv } from "./env";
// A failed query throws a QueryError (D115): replaced before the first query.
import "./query-errors";
import * as schema from "./schema";

export type Db = NeonDatabase<typeof schema>;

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
