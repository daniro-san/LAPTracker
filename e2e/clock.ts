// The e2e suite on another date (issue 968): `E2E_DATE=2026-12-06T15:00:00Z pnpm test:e2e`. The config turns
// E2E_DATE into one shift, E2E_CLOCK_SHIFT_MS, that every clock of the run moves by: the runner, its
// workers and the seed (the config imports this file), `next build` and `next start` (`--import` of this
// file), the browser (an init script, e2e/fixtures/test.ts) and the database's now() (e2e/global-setup.ts).
// Time still runs. The app is not changed.

/** Make Date read `shiftMs` later. Self-contained: the browser gets it as an init script. */
export function shiftDate(shiftMs: number) {
  const Real = globalThis.Date;
  const Shifted = function (this: unknown, ...args: unknown[]) {
    const now = Real.now() + shiftMs;
    if (!new.target) return new Real(now).toString();
    return Reflect.construct(Real, args.length > 0 ? args : [now], new.target) as Date;
  } as unknown as DateConstructor;
  // Own properties, not inherited ones: Next's build copies Date's own statics (UTC, parse) when it wraps it.
  for (const key of ["UTC", "parse"] as const) {
    Object.defineProperty(Shifted, key, { value: Real[key], writable: true, configurable: true });
  }
  Object.defineProperty(Shifted, "prototype", { value: Real.prototype });
  Object.defineProperty(Shifted, "now", {
    value: () => Real.now() + shiftMs,
    writable: true,
    configurable: true,
  });
  globalThis.Date = Shifted;
}

/** The run's shift in milliseconds; 0 on the real date. */
export const clockShift = () => Number(process.env.E2E_CLOCK_SHIFT_MS ?? 0);

/** The database's clock functions, `shiftMs` later, ahead of pg_catalog's on the database's search_path. */
export const clockSql = (database: string, shiftMs: number) =>
  [
    "create schema e2e_clock;",
    ...["now", "transaction_timestamp", "statement_timestamp", "clock_timestamp"].map(
      (fn) =>
        `create function e2e_clock.${fn}() returns timestamptz language sql ${fn === "clock_timestamp" ? "volatile" : "stable"} as $$ select pg_catalog.${fn}() + interval '${shiftMs} milliseconds' $$;`,
    ),
    `alter database "${database}" set search_path = "$user", public, e2e_clock, pg_catalog;`,
  ].join("\n");

// Once, in the runner, which loads the config first: its workers and servers inherit the same shift.
const date = process.env.E2E_DATE;
if (date && process.env.E2E_CLOCK_SHIFT_MS === undefined) {
  const at = Date.parse(date);
  if (Number.isNaN(at)) throw new Error(`E2E_DATE is not a date: ${date}`);
  process.env.E2E_CLOCK_SHIFT_MS = String(at - Date.now());
}

const SHIFTED = Symbol.for("e2e.clock.shifted");
const shift = clockShift();
const scope = globalThis as typeof globalThis & { [SHIFTED]?: true };
if (shift !== 0 && !scope[SHIFTED]) {
  shiftDate(shift);
  scope[SHIFTED] = true;
}
