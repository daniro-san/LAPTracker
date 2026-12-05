// A failed query leaves the database layer as a QueryError (D115): what failed, from fixed or
// checked values only, with no link to the driver's error. Drizzle makes its own error in one place,
// `PgPreparedQuery.queryWithCache`, which every query of both drivers goes through; it is replaced
// there. lib/query-errors.test.ts fails on a drizzle-orm version where a query no longer goes through it.
// Every module that opens a database imports this one.
import { getTableName, is } from "drizzle-orm";
import { PgPreparedQuery, PgTable } from "drizzle-orm/pg-core";

import {
  databaseDown,
  QUERY_OPERATIONS,
  queryErrorMessage,
  UNNAMED_QUERY,
  type DownFlag,
} from "./data-unavailable";
import * as schema from "./schema";
import * as alliances from "./schema-alliances";
import * as board from "./schema-board";
import * as discord from "./schema-discord";
import * as features from "./schema-features";
import * as feedback from "./schema-feedback";
import * as imports from "./schema-import";
import * as invites from "./schema-invites";
import * as keys from "./schema-keys";
import * as kvk from "./schema-kvk";
import * as notices from "./schema-notices";
import * as push from "./schema-push";
import * as retention from "./schema-retention";
import * as shield from "./schema-shield";
import * as squads from "./schema-squads";
import * as thefts from "./schema-thefts";
import * as warRoom from "./schema-war-room";

/** A Postgres error code: a known class, then three letters or digits. */
const SQLSTATE = /^(?:[0-5][0-9A-Z]|58|72|F0|HV|P0|XX)[0-9A-Z]{3}$/;
/** The socket's codes `databaseDown` knows. */
const SYSCALLS = [
  "ECONNREFUSED",
  "ECONNRESET",
  "ETIMEDOUT",
  "ENOTFOUND",
  "EAI_AGAIN",
  "EHOSTUNREACH",
  "ENETUNREACH",
];
/** Every table of ours; a test reads the schema files and fails when one is missing. */
const TABLES = new Set(
  [
    schema,
    alliances,
    board,
    discord,
    features,
    feedback,
    imports,
    invites,
    keys,
    kvk,
    notices,
    push,
    retention,
    shield,
    squads,
    thefts,
    warRoom,
  ].flatMap((file) =>
    Object.values(file).flatMap((t: unknown) => (is(t, PgTable) ? [getTableName(t)] : [])),
  ),
);

/** What Drizzle's builders say about their own query; nothing for a raw `execute` or a relational query. */
interface QueryMetadata {
  type?: unknown;
  tables?: unknown;
}

/** `read`'s value, or `otherwise` when it throws: a driver's field may be a getter. */
function safely<T>(read: () => T, otherwise: T): T {
  try {
    return read();
  } catch {
    return otherwise;
  }
}

/** The first checked code on `error` or on an error it wraps. */
function codeOf(error: unknown): string | undefined {
  for (let e = error, depth = 0; e instanceof Error && depth < 5; e = e.cause, depth++) {
    const { code } = e as { code?: unknown };
    if (typeof code === "string" && (SQLSTATE.test(code) || SYSCALLS.includes(code))) return code;
  }
  return undefined;
}

/** "insert member_facts", "select" or "query": Drizzle's operation and our schema's tables, never SQL text. */
function labelOf(metadata: QueryMetadata | undefined): string {
  const operation = QUERY_OPERATIONS.find((o) => o === metadata?.type) ?? UNNAMED_QUERY;
  const named: unknown[] = Array.isArray(metadata?.tables) ? metadata.tables : [];
  return [operation, ...[...TABLES].filter((t) => named.includes(t))].join(" ");
}

/** A failed query: its operation and tables, its code, and whether the database was unreachable (D143). */
export class QueryError extends Error implements DownFlag {
  readonly databaseDown: boolean;
  /** As on the driver's error; left out when there is no checked code. */
  readonly code?: string;

  constructor(label: string, code: string | undefined, down: boolean) {
    super(queryErrorMessage(label, code, down));
    this.databaseDown = down;
    if (code !== undefined) this.code = code;
  }
}

type QueryWithCache = (
  this: { queryMetadata?: QueryMetadata },
  ...args: unknown[]
) => Promise<unknown>;

/** On the prototype once replaced: a bundle or a hot reload that loads this module again leaves it. */
const REPLACED = Symbol.for("laptracker.query-errors");

function replaceQueryErrors(): void {
  const prototype = PgPreparedQuery.prototype as unknown as {
    queryWithCache?: QueryWithCache;
    [REPLACED]?: true;
  };
  const run = prototype.queryWithCache;
  if (typeof run !== "function" || prototype[REPLACED]) return;
  prototype[REPLACED] = true;
  prototype.queryWithCache = async function (...args) {
    try {
      return await run.apply(this, args);
    } catch (error) {
      throw new QueryError(
        safely(() => labelOf(this.queryMetadata), "query"),
        safely(() => codeOf(error), undefined),
        safely(() => databaseDown(error), false),
      );
    }
  };
}

replaceQueryErrors();
