// The one guard for which events public reads may see (D28). `publicEvent` keeps out rehearsals and
// admin-only manual rounds; `chainEvent` is the subset that takes part in "since the previous event"
// comparisons, ranks history and player history: every real event, and manual rounds set to
// "public in history".
import { and, eq, ne, not, or, sql } from "drizzle-orm";

import type { Phase } from "../repo";
import { phaseSnapshot } from "../repo/snapshots";
import { events, snapshots } from "../schema";

// INVARIANT queries.phases-not-samples: a read of an event's Before and After keeps its samples (D69) out,
// so every page, route and message built on them reads exactly as before samples existed. Only
// `eventSamples` (lib/queries/samples.ts), `progressRows` (lib/queries/progress-rows.ts: alliance totals),
// `latestSamples` (lib/queries/so-far.ts: each alliance's newest usable sample's member arrays, for Movers
// and the alliance page so far), `memberTurnoutSoFar` (lib/queries/turnout.ts: each alliance's newest
// sample's member arrays), `rangeReads` and `killsRange` (lib/queries/kills-range.ts),
// `playerEventReadings` (lib/queries/player-event.ts: one player's element of each sample's arrays),
// `eventReadings` (lib/repo/event-readings.ts: the desk map, one alliance's members of one event, D163),
// `publicKvkMud` (lib/queries/kvk-mud.ts: counts of sample places, D163 amendment 2026-11-29c), `stepGainers`
// (lib/queries/kills-steps.ts: kills per sample step, D173) and
// the admin run lists read samples. The predicate is defined once, in lib/repo/snapshots.ts, because lib/repo readers need it too. Since D160 it is the event's Start
// and End only; `betweenWindows` is the Befores and Afters between windows, read to sum the windows' changes.
export { betweenWindows, phaseSnapshot } from "../repo/snapshots";

/**
 * INVARIANT queries.end-finished-once (#931): an End (the last window's After) that has not finished once:
 * its first run is running, was killed, crashed, or finished with nothing read. Its rows are half an End, so no
 * public read shows them and the figures so far stay. `calls_used` is added only when a run finishes (a
 * crash adds 0), so it is 0 until then. A run again of a finished End keeps counting as the End, never as
 * a step back to a sample; it overwrites its rows in place, so what it deleted cannot be shown. The columns
 * are written with their table: inside the subquery a bare "id" would be the subquery's own.
 */
export const unfinishedEnd = sql<boolean>`(
  "snapshots"."phase" = 'after' and not "snapshots"."between_windows" and (
    ("snapshots"."status" in ('running', 'failed') and "snapshots"."calls_used" = 0)
    or ("snapshots"."status" = 'failed' and not exists (
      select 1 from alliance_snapshots read
      where read.snapshot_id = "snapshots"."id" and read.error is null
    ))
  ))`;

/** The event's Start and its End once that has finished: what a public read of the two shows. */
export const storedPhase = and(phaseSnapshot, not(unfinishedEnd));

/** A reading that can be used: its run is done, or is a finished End's run again. */
export const finishedRun = and(
  or(
    ne(snapshots.status, "running"),
    and(eq(snapshots.phase, "after"), eq(snapshots.betweenWindows, false)),
  ),
  not(unfinishedEnd),
);

/** `snapshots.phase` typed as the two phases, for a select filtered with `phaseSnapshot`. */
export const phaseColumn = sql<Phase>`${snapshots.phase}`;

// INVARIANT queries.public-event: no public read selects an event without this predicate.
export const publicEvent = and(eq(events.isTest, false), ne(events.visibility, "admin"));

export const chainEvent = and(
  publicEvent,
  or(eq(events.manual, false), eq(events.visibility, "history")),
);
