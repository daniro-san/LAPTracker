// `/events` (issue 899): the public events (`listEvents`: `publicEvent`, newest first), a page at a time,
// each with its type as the app names it elsewhere: a manual round (D28), a KvK (`isKvkDay`, #806) or an
// Origin of Chaos.
import { isKvkDay, serverDay, type ScheduleConfig } from "@/lib/schedule";

export const EVENTS_PER_PAGE = 25;

export type EventKind = "manual" | "kvk" | "originOfChaos";

/** One page of `events`, kept in their order; `asked` is clamped to the pages there are. */
export function eventIndexPage<E extends { manual: boolean; eventAtUtc: Date }>(
  events: readonly E[],
  asked: number,
  cfg: Pick<ScheduleConfig, "SERVER_TZ">,
) {
  const pages = Math.max(1, Math.ceil(events.length / EVENTS_PER_PAGE));
  const page = Math.min(Math.max(1, asked), pages);
  const kind = (e: E): EventKind =>
    e.manual ? "manual" : isKvkDay(serverDay(e.eventAtUtc, cfg)) ? "kvk" : "originOfChaos";
  const rows = events
    .slice((page - 1) * EVENTS_PER_PAGE, page * EVENTS_PER_PAGE)
    .map((e) => ({ ...e, kind: kind(e) }));
  return { rows, page, pages };
}
