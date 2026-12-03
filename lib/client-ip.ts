// The visitor's address, in a module of its own: the /ingest proxy needs only this, and importing it from
// lib/auth made every cold /ingest instance load the database, the schema and the notifier too.
/**
 * Vercel overwrites x-real-ip and x-forwarded-for at its edge, so a client cannot choose its key:
 * verified on production on 2026-11-06 with forged headers on a no-PIN request (D42).
 */
export function clientIp(headers: Headers): string {
  const real = headers.get("x-real-ip")?.trim();
  if (real) return real;
  return headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}
