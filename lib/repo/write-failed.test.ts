// codeOnly (D170) drops an error but keeps whether the database was unreachable (D143), nested calls too.
import { describe, expect, it } from "vitest";

import { databaseDown } from "../data-unavailable";
import { codeOnly } from "./write-failed";

const coded = (code: string) => Object.assign(new Error("x"), { code });

/** What codeOnly throws for `cause`, wrapped as Drizzle wraps it: with the row in its message. */
const thrown = (cause: unknown, work = codeOnly) =>
  work("rosters", () =>
    Promise.reject(new Error("Failed query\nparams: 98765,Wren", { cause })),
  ).then(
    () => null,
    (e: unknown) => e as Error,
  );

describe("codeOnly", () => {
  it.each([
    ["Connection terminated unexpectedly", new Error("Connection terminated unexpectedly")],
    ["57P01", coded("57P01")],
    ["ECONNRESET", coded("ECONNRESET")],
    ["a WebSocket error event", new Event("error")],
  ])("keeps that the database was down, and nothing else: %s", async (name, cause) => {
    const label = name === "57P01" ? name : "connection";
    const nested: typeof codeOnly = (table, work) => codeOnly("outer", () => codeOnly(table, work));
    for (const [error, message] of [
      [await thrown(cause), `rosters.write_failed Error ${label}`],
      [await thrown(cause, nested), `outer.write_failed Error ${label}`],
    ] as const) {
      expect(databaseDown(error)).toBe(true);
      expect(error?.message).toBe(message);
      expect(Object.entries(error ?? {})).toEqual([
        ["databaseDown", true],
        ["writeCode", label],
      ]);
      expect(error?.cause).toBeUndefined();
      expect(error?.stack).not.toMatch(/98765|Wren/);
    }
    // The driver can also reject with the event itself.
    expect(databaseDown(await codeOnly("t", () => Promise.reject(cause)).catch((e) => e))).toBe(
      true,
    );
  });

  it("says the database was not down for any other failure", async () => {
    for (const [cause, label] of [
      [coded("22P05"), "22P05"],
      [new Error("x"), "unknown"],
    ] as const) {
      const error = await thrown(cause);
      expect(databaseDown(error)).toBe(false);
      expect(error?.message).toBe(`rosters.write_failed Error ${label}`);
      expect(Object.entries(error ?? {})).toEqual([
        ["databaseDown", false],
        ["writeCode", label],
      ]);
    }
  });
});
