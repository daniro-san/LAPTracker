// A failed query's error (D115): it says what failed, and holds nothing of the query's values, its SQL or the
// driver's error, however it is printed. Guards drizzle-orm: an upgrade where a query no longer goes through
// `queryWithCache` fails here. No network: PGlite, and the production driver with its Pool's query replaced.
import { Console } from "node:console";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { inspect } from "node:util";

import { Client, Pool } from "@neondatabase/serverless";
import { eq, getTableName, is, sql } from "drizzle-orm";
import { PgPreparedQuery, PgTable } from "drizzle-orm/pg-core";
import * as nextLog from "next/dist/build/output/log";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { databaseDown, DataUnavailableError } from "./data-unavailable";
import { openDb, type Db } from "./db";
import { openTestDb, truncateAll } from "./db.test-helpers";
import { QueryError } from "./query-errors";
import { workspaces } from "./schema";

/** Invented text that looks like code, in several scripts, with quotes, a line break and a place. */
const VALUE = `Bramble.map("x") of 'Lantern'\nKeep \u{1F9D9} ‮שלום 48213,90577 ${"long ".repeat(200)}`;
const TRACES =
  /Bramble|Lantern|Keep|\u{1F9D9}|1f9d9|שלום|48213|90577|long long|::integer|\$1|syntax for type|already exists/iu;

/** Everything a logger, an inspector or a serializer can read from `thrown`, and what both of Next's print. */
function printed(thrown: unknown): string {
  const out: string[] = [];
  const write = (chunk: unknown) => {
    out.push(String(chunk));
    return true;
  };
  const spies = [process.stdout, process.stderr].map((s) =>
    vi.spyOn(s, "write").mockImplementation(write),
  );
  const real = new Console(process.stdout, process.stderr);
  const log = vi.spyOn(console, "error").mockImplementation((...args) => real.error(...args));
  console.error(thrown);
  nextLog.error(thrown);
  [...spies, log].forEach((s) => s.mockRestore());
  expect(out.length).toBeGreaterThan(1);
  for (let e: unknown = thrown, depth = 0; e instanceof Error && depth < 5; e = e.cause, depth++) {
    out.push(e.stack ?? "", String(e), JSON.stringify(e));
    out.push(...Reflect.ownKeys(e).map((k) => inspect(Reflect.get(e as Error, k))));
  }
  for (const options of [{}, { getters: true }, { showProxy: true, showHidden: true }])
    out.push(inspect(thrown, { depth: Infinity, maxStringLength: Infinity, ...options }));
  return out.join("\n");
}

const thrownBy = (work: () => Promise<unknown>) =>
  work().then(
    () => null,
    (e: unknown) => e,
  );
/** What a query with Drizzle's `queryMetadata` throws when the driver fails with `error`. */
function failed(error: unknown, queryMetadata?: unknown) {
  const { queryWithCache } = PgPreparedQuery.prototype as unknown as {
    queryWithCache: (sqlText: string, params: unknown[], run: () => unknown) => Promise<unknown>;
  };
  return thrownBy(() =>
    queryWithCache.call({ queryMetadata }, "select $1", [VALUE], () => Promise.reject(error)),
  ) as Promise<QueryError>;
}
const badNumber = sql`${VALUE}::text::integer`;
const row = { slug: "one", unionId: 7, discordGuildId: VALUE, leaderRoleIds: [VALUE] };

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(() => truncateAll(db));
afterEach(() => vi.restoreAllMocks());

const CASES: [name: string, said: string, run: (on: Db) => Promise<unknown>][] = [
  [
    "a builder's select",
    "select workspaces (22P02)",
    (on) => on.select().from(workspaces).where(eq(workspaces.unionId, badNumber)),
  ],
  [
    "an insert that conflicts",
    "insert workspaces (23505)",
    async (on) => {
      await on.insert(workspaces).values(row);
      await on.insert(workspaces).values({ ...row, slug: "two", unionId: 8 });
    },
  ],
  ["a raw execute", "query (22P02)", (on) => on.execute(sql`select ${badNumber}`)],
  [
    "a relational query",
    "query (22P02)",
    (on) => on.query.workspaces.findFirst({ where: (t) => eq(t.unionId, badNumber) }),
  ],
  [
    "a prepared statement",
    "select workspaces (22P02)",
    (on) =>
      on
        .select()
        .from(workspaces)
        .where(eq(workspaces.unionId, sql`${sql.placeholder("v")}::text::integer`))
        .prepare("invented")
        .execute({ v: VALUE }),
  ],
  [
    "a nested transaction",
    "query (22P02)",
    (on) =>
      on.transaction((tx) => tx.transaction((inner) => inner.execute(sql`select ${badNumber}`))),
  ],
];

describe("a failed query's error (D115)", () => {
  it.each(CASES)("says what failed and holds no value: %s", async (_, said, run) => {
    const e = await thrownBy(() => run(db));
    expect(e).toBeInstanceOf(QueryError);
    expect((e as QueryError).message).toBe(`Database query failed: ${said}`);
    expect((e as QueryError).stack).toMatch(/\n\s+at /);
    const wrapped = new AggregateError([new Error("wrapped", { cause: e })], "several");
    for (const thrown of [e, new DataUnavailableError(e), wrapped]) {
      const text = printed(thrown);
      expect(text).toContain(`Database query failed: ${said}`);
      expect(text).not.toMatch(TRACES);
    }
  });

  it("holds through the production driver, in and out of a transaction, and keeps an outage (D143)", async () => {
    const refused = () =>
      Object.assign(new Error(`Connection terminated: ${VALUE}`), { detail: VALUE, where: VALUE });
    const client = { query: () => Promise.reject(refused()), release: () => {} };
    vi.spyOn(Pool.prototype, "query").mockImplementation(() => Promise.reject(refused()) as never);
    vi.spyOn(Pool.prototype, "connect").mockImplementation(
      () => Promise.resolve(client as unknown as Client) as never,
    );
    const real = openDb("postgres://invented:invented@127.0.0.1:9/invented").db;
    for (const run of [
      () => real.insert(workspaces).values(row),
      () => real.execute(sql`select ${VALUE}`),
      () => real.transaction((tx) => tx.execute(sql`select ${VALUE}`)),
    ]) {
      const e = await thrownBy(run);
      expect(e).toBeInstanceOf(QueryError);
      expect(databaseDown(e)).toBe(true);
      const text = printed(e);
      expect(text).toContain("(connection)");
      expect(text).not.toMatch(TRACES);
    }
  });

  it("names every table of the schema files", async () => {
    const dir = import.meta.dirname;
    const files = readdirSync(dir).filter((f) => /^schema(?:-[a-z]+)?\.ts$/.test(f));
    const tables = new Set<string>();
    for (const f of files)
      for (const t of Object.values((await import(join(dir, f))) as object) as unknown[])
        if (is(t, PgTable)) tables.add(getTableName(t));
    expect(tables.size).toBeGreaterThan(0);
    for (const t of tables)
      expect((await failed(VALUE, { type: "insert", tables: [t] })).message).toContain(
        `insert ${t} (`,
      );
  });

  it("takes only checked values from the driver and Drizzle, and survives a field that throws", async () => {
    const coded = (code: unknown, extra: object = {}) =>
      Object.assign(new Error(VALUE), { code }, extra);
    const throws = new Error(VALUE);
    for (const key of ["code", "cause", "message"])
      Object.defineProperty(throws, key, {
        get: () => {
          throw new Error(VALUE);
        },
      });
    const fields = { table: VALUE, constraint: VALUE, column: VALUE, hint: VALUE };
    for (const [error, metadata, said, code] of [
      [coded("23505", fields), { type: "insert", tables: ["Bramble"] }, "insert (23505)", "23505"],
      [coded("KEEP1"), { type: VALUE, tables: VALUE }, "query (no code)", undefined],
      [new Error("outer", { cause: coded("23503") }), undefined, "query (23503)", "23503"],
      [coded("ECONNRESET"), undefined, "query (ECONNRESET)", "ECONNRESET"],
      [throws, { tables: ["workspaces", VALUE] }, "query workspaces (no code)", undefined],
      [VALUE, undefined, "query (no code)", undefined],
      [new Event("error"), undefined, "query (connection)", undefined],
    ] as const) {
      const e = await failed(error, metadata);
      expect(e.message).toBe(`Database query failed: ${said}`);
      expect(e.code).toBe(code);
      expect(printed(e)).not.toMatch(TRACES);
    }
  });

  it("replaces the method once, keeps a result as it is, and every module that opens a database loads it", async () => {
    const before = Object.getOwnPropertyDescriptor(PgPreparedQuery.prototype, "queryWithCache");
    vi.resetModules();
    await import("./query-errors");
    expect(
      Object.getOwnPropertyDescriptor(PgPreparedQuery.prototype, "queryWithCache")?.value,
    ).toBe(before?.value);
    await db.insert(workspaces).values(row);
    expect(await db.select({ v: workspaces.discordGuildId }).from(workspaces)).toEqual([
      { v: VALUE },
    ]);

    const opens = readdirSync(import.meta.dirname, { recursive: true, encoding: "utf8" })
      .filter((f) => f.endsWith(".ts") && f !== "query-errors.test.ts")
      .map((f) => [f, readFileSync(join(import.meta.dirname, f), "utf8")] as const)
      .filter(([, text]) => /from "drizzle-orm\/(?:neon|pglite)[\w-]*"/.test(text));
    expect(opens.map(([f]) => f).sort()).toEqual(["db.test-helpers.ts", "db.ts"]);
    for (const [, text] of opens) expect(text).toContain('import "./query-errors";');
  });
});
