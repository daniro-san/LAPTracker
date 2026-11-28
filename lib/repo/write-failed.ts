// A write that carries a full upstream answer (D170) fails with its class and Postgres code only.

/** The Postgres code of a failed query (drizzle keeps the driver's error as `cause`), else "unknown". */
function pgCode(e: unknown): string {
  for (let at: unknown = e; at instanceof Error; at = at.cause) {
    const code = (at as { code?: unknown }).code;
    if (typeof code === "string" && /^[0-9A-Z]{5}$/.test(code)) return code;
  }
  return "unknown";
}

/**
 * A failed write leaves as its class and Postgres code only. A database error quotes the query's
 * parameters, here the full answer with x, y, online and avatar_url, and app_errors and console.error keep
 * a message (D71, as lib/private/http.ts `privately`; lib/ may not import lib/private). No `cause`.
 */
export const codeOnly = <T>(table: string, work: () => Promise<T>): Promise<T> =>
  work().catch((e: unknown) => {
    const name = e instanceof Error ? e.name : "unknown";
    throw new Error(`${table}.write_failed ${name} ${pgCode(e)}`);
  });
