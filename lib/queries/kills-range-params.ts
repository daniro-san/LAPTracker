// The URL's names for Kills by time's two readings (lib/queries/kills-range.ts). Imports nothing, so the
// client-side picker (app/_ui/RangeForm.tsx) reads them without the query module.
export const RANGE_PARAMS = { from: "kills_from", to: "kills_to" } as const;
