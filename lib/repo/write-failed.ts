// A write that carries a full upstream answer (D170) fails with its class and Postgres code only, and whether
// the database was unreachable (D143).
import { databaseDown, type DownFlag } from "../data-unavailable";
import { ClaimLostError } from "./claim";

/** The Postgres code of a failed query (drizzle keeps the driver's error as `cause`), or null. */
function pgCode(e: unknown): string | null {
  for (let at: unknown = e; at instanceof Error; at = at.cause) {
    const code = (at as { code?: unknown }).code;
    if (typeof code === "string" && /^[0-9A-Z]{5}$/.test(code)) return code;
  }
  return null;
}

/**
 * A failed write's safe code: the one `codeOnly` kept, else the Postgres code, else `connection` when the
 * database was unreachable, else `unknown`. Never the message, which can quote the row.
 */
export function writeFailureCode(e: unknown): string {
  const kept = e instanceof Error ? (e as { writeCode?: unknown }).writeCode : undefined;
  if (typeof kept === "string") return kept;
  return pgCode(e) ?? (databaseDown(e) ? "connection" : "unknown");
}

/**
 * A failed write leaves as its class and Postgres code only. A database error quotes the query's
 * parameters, here the full answer with x, y, online and avatar_url, and app_errors and console.error keep
 * a message (D71, as lib/private/http.ts `privately`; lib/ may not import lib/private). No `cause`; the code
 * stays in `writeCode` for the callers' logs (`writeFailureCode`). The flag
 * keeps D143's rule (no cache clear while the database is down); nested calls keep it too. A lost claim
 * (issue 951) is our own fixed text and passes as it is.
 */
export const codeOnly = <T>(table: string, work: () => Promise<T>): Promise<T> =>
  work().catch((e: unknown) => {
    if (e instanceof ClaimLostError) throw e;
    const name = e instanceof Error ? e.name : "unknown";
    const flag: DownFlag = { databaseDown: databaseDown(e) };
    const writeCode = writeFailureCode(e);
    throw Object.assign(new Error(`${table}.write_failed ${name} ${writeCode}`), flag, {
      writeCode,
    });
  });
