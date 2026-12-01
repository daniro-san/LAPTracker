// `/events` (issue 899): the public events (`listEvents`: `publicEvent`, newest first), a page at a time,
// each with its type as the app names it elsewhere: a manual round (D28), a KvK (`isKvkDay`, #806) or an
// Origin of the Curse. An event still ahead with no complete reading is "upcoming".
import { isKvkDay, serverDay, type ScheduleConfig } from "@/lib/schedule";

export const EVENTS_PER_PAGE = 25;

export type EventKind = "manual" | "kvk" | "originOfChaos";

/** The event is still ahead and has no complete reading (`homeEvent`'s data rule): the home page names it
 * "Next event" and /events marks it upcoming. */
export const isUpcoming = (
  e: { eventAtUtc: Date; snapshots: readonly { status: string }[] },
  now: Date,
) => e.eventAtUtc > now && !e.snapshots.some((s) => s.status === "complete");

/** One page of `events`, kept in their order; `asked` is clamped to the pages there are. */
export function eventIndexPage<
  E extends { manual: boolean; eventAtUtc: Date; snapshots: readonly { status: string }[] },
>(events: readonly E[], asked: number, cfg: Pick<ScheduleConfig, "SERVER_TZ">, now: Date) {
  const pages = Math.max(1, Math.ceil(events.length / EVENTS_PER_PAGE));
  const page = Math.min(Math.max(1, asked), pages);
  const kind = (e: E): EventKind =>
    e.manual ? "manual" : isKvkDay(serverDay(e.eventAtUtc, cfg)) ? "kvk" : "originOfChaos";
  const rows = events
    .slice((page - 1) * EVENTS_PER_PAGE, page * EVENTS_PER_PAGE)
    .map((e) => ({ ...e, kind: kind(e), upcoming: isUpcoming(e, now) }));
  return { rows, page, pages };
}
