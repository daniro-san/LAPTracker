// events table. An event carries its own phase times (before_at, after_at): scheduled events get them from
// the env when the tick creates the row, rehearsals from the moment they are created (plan §3.1). Since D160
// an event has 1 to 4 windows (event_windows), each with its own Before, After and samples; before_at is
// window 1's Before and after_at the last window's After.
import { and, asc, desc, eq, gt, isNull, lt, lte, notExists, or, sql } from "drizzle-orm";

import type { Db } from "../db";
import { allianceSnapshots, events, eventWindows, snapshots } from "../schema";
import { claimedWrite, type RunClaim } from "./claim";
import type { EventRow, Phase } from "./index";
import { findSnapshot, phaseSnapshot } from "./snapshots";

export type ManualVisibility = "admin" | "standalone" | "history";

export async function getEvent(db: Db, eventId: number): Promise<EventRow | null> {
  const [row] = await db
    .select({ id: events.id, allianceIds: events.allianceIds })
    .from(events)
    .where(eq(events.id, eventId));
  return row ?? null;
}

/**
 * The event's alliance list, set to `ids` only while it is empty. INVARIANT event.list-written-once (issue
 * 951): one conditional statement, so of two Starts only one sets it and both get the list that was set.
 * A later window's Before (`window` > 1) sets it only while the event has no alliance row either: a row may
 * have used a list that the build before #955 then emptied, so it is never guessed again.
 */
export async function setFirstAllianceIds(
  db: Db,
  eventId: number,
  ids: number[],
  claim: RunClaim,
  window = 1,
): Promise<number[]> {
  const unread = notExists(
    db
      .select({ one: allianceSnapshots.id })
      .from(allianceSnapshots)
      .innerJoin(snapshots, eq(snapshots.id, allianceSnapshots.snapshotId))
      .where(eq(snapshots.eventId, eventId)),
  );
  const [set] = await claimedWrite(db, claim, (tx) =>
    tx
      .update(events)
      .set({ allianceIds: ids })
      .where(
        and(
          eq(events.id, eventId),
          eq(sql`cardinality(${events.allianceIds})`, 0),
          window > 1 ? unread : undefined,
        ),
      )
      .returning({ ids: events.allianceIds }),
  );
  return set?.ids ?? (await getEvent(db, eventId))?.allianceIds ?? [];
}

/** What a run needs to know about its event. */
export interface EventInfo {
  id: number;
  /** `events.name`: a manual round's name goes in its Discord messages. */
  name: string;
  isTest: boolean;
  /** D28: a manual event is run only by the admin buttons and has no schedule. */
  manual: boolean;
  /** Manual rounds: post the public Discord message when a run finishes. */
  postPublic: boolean;
  /** D31: Discord's id of this event's message in each channel; null until the first post. */
  discordPublicMessageId: string | null;
  discordAdminMessageId: string | null;
  /** When the event starts: a scheduled Before is not read again past it (D63). */
  eventAtUtc: Date;
  beforeAt: Date;
  afterAt: Date;
}

const infoColumns = {
  id: events.id,
  name: events.name,
  isTest: events.isTest,
  manual: events.manual,
  postPublic: events.postPublic,
  discordPublicMessageId: events.discordPublicMessageId,
  discordAdminMessageId: events.discordAdminMessageId,
  eventAtUtc: events.eventAtUtc,
  beforeAt: events.beforeAt,
  afterAt: events.afterAt,
};

export interface NewEvent {
  name: string;
  eventAtUtc: Date;
  beforeAt: Date;
  afterAt: Date;
  /** 1 to 4 windows in time order (D160); absent: one window from beforeAt to afterAt. */
  windows?: { beforeAt: Date; afterAt: Date }[];
}

/** One window of an event (D160): `n` from 1, its Before and After times. */
export interface EventWindow {
  n: number;
  beforeAt: Date;
  afterAt: Date;
}

/** Stores an event's windows: NewEvent's windows, else one from its own times. A window that exists keeps
 * its times (D21). */
export async function insertEventWindows(
  db: Pick<Db, "insert">,
  eventId: number,
  event: Pick<NewEvent, "beforeAt" | "afterAt" | "windows">,
): Promise<void> {
  const rows = (event.windows ?? [event]).map((w, i) => ({
    eventId,
    n: i + 1,
    beforeAt: w.beforeAt,
    afterAt: w.afterAt,
  }));
  await db.insert(eventWindows).values(rows).onConflictDoNothing();
}

/**
 * An event's windows in order (D160). An event with no window rows (a row inserted by hand, as tests and the
 * seed do) is one window from its own before_at to after_at.
 */
export async function getEventWindows(
  db: Db,
  event: { id: number; beforeAt: Date; afterAt: Date },
): Promise<EventWindow[]> {
  const rows = await listEventWindows(db, event.id);
  return rows.length > 0 ? rows : [{ n: 1, beforeAt: event.beforeAt, afterAt: event.afterAt }];
}

/** The event's stored window rows in order; none for an event inserted by hand. */
export async function listEventWindows(db: Db, eventId: number): Promise<EventWindow[]> {
  return db
    .select({ n: eventWindows.n, beforeAt: eventWindows.beforeAt, afterAt: eventWindows.afterAt })
    .from(eventWindows)
    .where(eq(eventWindows.eventId, eventId))
    .orderBy(asc(eventWindows.n));
}

/**
 * The scheduled event at `eventAtUtc`, created on first use with no alliances (the BEFORE run copies
 * them) and with its windows (D160). Insert-or-nothing then select, so two concurrent ticks end up with the
 * same row. A row that exists keeps its times and windows (D21); one with no window rows (created by the
 * build before D160, between a release's migration and its deployment) gets window 1 from its own times.
 * `created`: this call's insert made it (the public pages' shared reads then need dropping, D143).
 */
export async function findOrCreateEvent(
  db: Db,
  event: NewEvent,
): Promise<EventInfo & { created: boolean }> {
  const { name, eventAtUtc, beforeAt, afterAt } = event;
  // One transaction: a second tick's insert waits on this one, so it never sees the row without its windows.
  const created = await db.transaction(async (tx) => {
    const [made] = await tx
      .insert(events)
      .values({ name, eventAtUtc, beforeAt, afterAt, allianceIds: [] })
      .onConflictDoNothing({ target: events.eventAtUtc })
      .returning({ id: events.id });
    if (made) await insertEventWindows(tx, made.id, event);
    return made !== undefined;
  });
  const [row] = await db
    .select(infoColumns)
    .from(events)
    .where(eq(events.eventAtUtc, event.eventAtUtc));
  if (!row) throw new Error("event row missing after insert");
  if (!created) await insertEventWindows(db, row.id, row);
  return { ...row, created };
}

export async function getEventInfo(db: Db, eventId: number): Promise<EventInfo | null> {
  const [row] = await db.select(infoColumns).from(events).where(eq(events.id, eventId));
  return row ?? null;
}

/** A public event with no schedule: both phase times are its creation time, so nothing is "not due". */
export async function createManualEvent(
  db: Db,
  name: string,
  now: Date,
  options: { visibility?: ManualVisibility; postPublic?: boolean } = {},
): Promise<EventInfo> {
  const [row] = await db
    .insert(events)
    .values({
      name,
      eventAtUtc: now,
      beforeAt: now,
      afterAt: now,
      allianceIds: [],
      manual: true,
      ...options,
    })
    .returning(infoColumns);
  if (!row) throw new Error("manual event row missing after insert");
  await insertEventWindows(db, row.id, row);
  return row;
}

/** D28 controls of a manual round. "admin" and a public Discord post cannot go together. */
export async function setManualSettings(
  db: Db,
  eventId: number,
  change: { visibility?: ManualVisibility; postPublic?: boolean },
): Promise<"ok" | "not-found" | "admin-cannot-post"> {
  const [row] = await db
    .select({ visibility: events.visibility, postPublic: events.postPublic })
    .from(events)
    .where(and(eq(events.id, eventId), eq(events.manual, true)));
  if (!row) return "not-found";
  const next = { ...row, ...change };
  if (next.visibility === "admin" && next.postPublic) return "admin-cannot-post";
  await db.update(events).set(next).where(eq(events.id, eventId));
  return "ok";
}

/**
 * Renames a public event (D39): a scheduled event at any time its row exists, a manual round once a
 * snapshot of it exists (D28). A rehearsal is never renamed. The result says why not otherwise.
 */
export async function renameEvent(
  db: Db,
  eventId: number,
  name: string,
): Promise<"ok" | "not-found" | "no-snapshot"> {
  const event = await getEventInfo(db, eventId);
  if (!event || event.isTest) return "not-found";
  if (!event.manual) {
    await db.update(events).set({ name }).where(eq(events.id, eventId));
    return "ok";
  }
  const [any] = await db
    .select({ id: snapshots.id })
    .from(snapshots)
    .where(eq(snapshots.eventId, eventId))
    .limit(1);
  if (!any) return "no-snapshot";
  await db.update(events).set({ name }).where(eq(events.id, eventId));
  return "ok";
}

/** Where we fought (issue 941, D174): the side (a KvK only) and the server, each null until the owner sets it. */
export interface Fought {
  side: "attack" | "defence" | null;
  server: number | null;
}

/** The scheduled events at or before `upTo`, newest first, at most `limit`, with where we fought. */
export function foughtEvents(db: Db, upTo: Date, limit: number) {
  return db
    .select({
      id: events.id,
      at: events.eventAtUtc,
      side: events.side,
      server: events.foughtOnServer,
    })
    .from(events)
    .where(and(eq(events.manual, false), eq(events.isTest, false), lte(events.eventAtUtc, upTo)))
    .orderBy(desc(events.eventAtUtc))
    .limit(limit);
}

/** Sets where we fought for one event, as the owner typed it on /admin; the route checks the event first. */
export async function setFought(db: Db, eventId: number, fought: Fought): Promise<void> {
  await db
    .update(events)
    .set({ side: fought.side, foughtOnServer: fought.server })
    .where(eq(events.id, eventId));
}

export async function setDiscordMessageId(
  db: Db,
  eventId: number,
  channel: "public" | "admin",
  messageId: string,
): Promise<void> {
  await db
    .update(events)
    .set(
      channel === "public"
        ? { discordPublicMessageId: messageId }
        : { discordAdminMessageId: messageId },
    )
    .where(eq(events.id, eventId));
}

export interface DuePhase {
  event: EventInfo;
  phase: Phase;
  /** The event window the phase belongs to (D160). */
  window: number;
  at: Date;
}

/**
 * Phases of any event window (scheduled or rehearsal) whose due window [x_at, x_at + window) holds `now`
 * and that have no snapshot row yet, earliest first (D160: each event window has its own Before and After).
 * The tick runs only the first.
 */
export async function duePhases(db: Db, now: Date, windowMs: number): Promise<DuePhase[]> {
  const opened = new Date(now.getTime() - windowMs);
  const open = (col: typeof eventWindows.beforeAt) => and(lte(col, now), gt(col, opened));
  const rows = await db
    .select({
      ...infoColumns,
      window: eventWindows.n,
      wBefore: eventWindows.beforeAt,
      wAfter: eventWindows.afterAt,
    })
    .from(events)
    .innerJoin(eventWindows, eq(eventWindows.eventId, events.id))
    // INVARIANT tick.skips-manual: a manual event is never run by the tick (D28).
    .where(
      and(eq(events.manual, false), or(open(eventWindows.beforeAt), open(eventWindows.afterAt))),
    );
  const candidates = rows.flatMap(({ window, wBefore, wAfter, ...event }) =>
    (["before", "after"] as const)
      .map((phase) => ({ event, phase, window, at: phase === "before" ? wBefore : wAfter }))
      .filter(({ at }) => at <= now && at > opened),
  );
  const due: DuePhase[] = [];
  for (const c of candidates) {
    // INVARIANT tick.once-per-phase: the tick never re-runs a phase that has a snapshot row.
    if (!(await findSnapshot(db, c.event.id, c.phase, c.window))) due.push(c);
  }
  return due.sort((a, b) => a.at.getTime() - b.at.getTime());
}

/**
 * The event window to sample at `slotAt` (D69, D160), or null. A window of a scheduled event or a rehearsal
 * (never a manual round) whose slot lies strictly after the window's Before slot and strictly before its
 * after_at, whose Before has finished, which has no After row yet, and whose event has no sample at this
 * slot. The caller passes the slot that holds now, so a missed slot is never caught up. Earliest Before
 * first; the tick runs one.
 */
export async function dueSample(
  db: Db,
  slotAt: Date,
): Promise<(EventInfo & { window: number }) | null> {
  // slotAt is on the grid, so "before_at < slotAt" is "the Before's slot is earlier than this one".
  const rows = await db
    .select({ ...infoColumns, window: eventWindows.n })
    .from(events)
    .innerJoin(eventWindows, eq(eventWindows.eventId, events.id))
    // INVARIANT tick.skips-manual: a manual round gets no samples (D28).
    .where(
      and(
        eq(events.manual, false),
        lt(eventWindows.beforeAt, slotAt),
        gt(eventWindows.afterAt, slotAt),
      ),
    )
    .orderBy(asc(eventWindows.beforeAt));
  for (const event of rows) {
    const { window } = event;
    const start = await findSnapshot(db, event.id, "before", window);
    if (!start || start.status === "running") continue;
    if (await findSnapshot(db, event.id, "after", window)) continue;
    const [taken] = await db
      .select({ id: snapshots.id })
      .from(snapshots)
      .where(
        and(
          eq(snapshots.eventId, event.id),
          eq(snapshots.phase, "sample"),
          eq(snapshots.slotAt, slotAt),
        ),
      );
    if (!taken) return event;
  }
  return null;
}

/**
 * The Befores and Afters of real scheduled events' windows still due after `now` on its UTC day, the quota
 * day (D160): what a daily read leaves quota for beyond a one-window event's two.
 */
export async function eventReadsDueToday(db: Db, now: Date): Promise<number> {
  const end = new Date(now);
  end.setUTCHours(24, 0, 0, 0);
  const due = (col: typeof eventWindows.beforeAt) =>
    sql<number>`count(*) filter (where ${col} > ${now} and ${col} < ${end})`.mapWith(Number);
  const [row] = await db
    .select({ before: due(eventWindows.beforeAt), after: due(eventWindows.afterAt) })
    .from(eventWindows)
    .innerJoin(events, eq(events.id, eventWindows.eventId))
    .where(and(eq(events.manual, false), eq(events.isTest, false)));
  return (row?.before ?? 0) + (row?.after ?? 0);
}

/** Claims the event's Friday check; true for exactly one caller. */
export async function claimQuotaCheck(db: Db, eventId: number, at: Date): Promise<boolean> {
  // INVARIANT tick.friday-check-once
  const rows = await db
    .update(events)
    .set({ quotaCheckedAt: at })
    .where(and(eq(events.id, eventId), isNull(events.quotaCheckedAt)))
    .returning({ id: events.id });
  return rows.length > 0;
}

/** Both snapshots of the scheduled event at this time are complete (not partial, failed or missing). */
export async function scheduledEventDone(db: Db, eventAtUtc: Date): Promise<boolean> {
  const rows = await db
    .select({ phase: snapshots.phase })
    .from(events)
    .innerJoin(snapshots, eq(snapshots.eventId, events.id))
    .where(
      and(
        eq(events.eventAtUtc, eventAtUtc),
        eq(events.manual, false),
        eq(events.isTest, false),
        eq(snapshots.status, "complete"),
        // Its Before and After: a complete sample (D69) is not one of the two.
        phaseSnapshot,
      ),
    );
  return new Set(rows.map((r) => r.phase)).size === 2;
}
