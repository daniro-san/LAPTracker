// A transaction on the production driver's Pool (issue 961): its client always goes back, so `close()` never
// waits for it, and its first error is the one thrown. No network: the Pool lends a client whose queries fail
// as a test says. Guards drizzle-orm: an upgrade where lib/db.ts's transaction no longer fits fails here.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

import { Pool, type Client } from "@neondatabase/serverless";
import { sql } from "drizzle-orm";
import { afterEach, expect, it, vi } from "vitest";

import { openDb } from "./db";
import { QueryError } from "./query-errors";
import { ClaimLostError } from "./repo/claim";

/** A client whose statement fails when `fails` names it, with that code when it is a string. */
function lend(fails: Record<string, string | true>) {
  const sent: string[] = [];
  const client = {
    query: async (q: string | { text: string }) => {
      const text = (typeof q === "string" ? q : q.text).trim().split(" ")[0] ?? "";
      sent.push(text);
      const code = fails[text];
      if (code) throw Object.assign(new Error(`${text} failed`), code === true ? {} : { code });
      return { rows: [], fields: [], rowCount: 0, command: text };
    },
    release: vi.fn(),
  };
  vi.spyOn(Pool.prototype, "connect").mockImplementation(
    () => Promise.resolve(client as unknown as Client) as never,
  );
  return { client, sent, ...openDb("postgres://invented:invented@127.0.0.1:9/invented") };
}

afterEach(() => vi.restoreAllMocks());

it("gives the client back, destroyed, when begin fails, so close() does not wait for it", async () => {
  const { client, db, close } = lend({ begin: "57P01" });
  const work = vi.fn(async () => 1);

  const thrown = await db.transaction(work).catch((e: unknown) => e);

  expect(thrown).toBeInstanceOf(QueryError);
  expect((thrown as QueryError).code).toBe("57P01");
  expect(work).not.toHaveBeenCalled();
  expect(client.release.mock.calls).toEqual([[true]]);
  await close();
});

it("throws the first error when the rollback fails too, and destroys the client", async () => {
  for (const [fails, first] of [
    [{ rollback: true }, ClaimLostError],
    [{ commit: "25P03", rollback: true }, QueryError],
  ] as const) {
    const { client, sent, db } = lend(fails);

    const thrown = await db
      .transaction(async (tx) => {
        await tx.execute(sql`select 1`);
        if (!("commit" in fails)) throw new ClaimLostError();
      })
      .catch((e: unknown) => e);

    expect(thrown).toBeInstanceOf(first);
    if (first === QueryError) expect((thrown as QueryError).code).toBe("25P03");
    expect(sent.at(-1)).toBe("rollback");
    expect(client.release.mock.calls).toEqual([[true]]);
    vi.restoreAllMocks();
  }
});

it("gives a healthy client back to the Pool after a commit and after an ordinary rollback", async () => {
  for (const fail of [false, true]) {
    const { client, sent, db } = lend({});

    await db
      .transaction(async (tx) => {
        await tx.execute(sql`select 1`);
        if (fail) throw new ClaimLostError();
      })
      .catch(() => undefined);

    expect(sent.at(-1)).toBe(fail ? "rollback" : "commit");
    expect(client.release.mock.calls).toEqual([[false]]);
    vi.restoreAllMocks();
  }
});

it("is drizzle-orm 0.45.4, the version lib/db.ts's transaction replaces: revisit it on an upgrade", () => {
  const file = createRequire(import.meta.url).resolve("drizzle-orm/neon-serverless");
  const pkg = file.slice(0, file.lastIndexOf("/neon-serverless/")) + "/package.json";
  expect(JSON.parse(readFileSync(pkg, "utf8")).version).toBe("0.45.4");
});
