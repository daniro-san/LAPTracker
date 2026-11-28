// What raw_json keeps of an upstream answer (D170): all of it, as parsed, less the top-level `quota`.

/** The answer without its top-level `quota`, which describes the key that made the call, not the game.
 * `player_reads` keeps it (D170). */
export function withoutQuota(raw: unknown): unknown {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return raw;
  const { quota, ...rest } = raw as Record<string, unknown>;
  void quota;
  return rest;
}

/**
 * The answer as jsonb can hold it. Postgres refuses a NUL and half of a surrogate pair (an emoji cut in two)
 * in jsonb, so one such character in any field would fail the whole row: each becomes U+FFFD.
 */
export function storable(value: unknown): unknown {
  if (typeof value === "string")
    return value.replaceAll("\0", "\uFFFD").replace(/\p{Surrogate}/gu, "\uFFFD");
  if (Array.isArray(value)) return value.map(storable);
  if (typeof value !== "object" || value === null) return value;
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [storable(k), storable(v)]));
}
