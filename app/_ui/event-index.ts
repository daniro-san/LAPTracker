// `/events` (issue 899): the public events (`listEvents`: `publicEvent`, newest first), a page at a time,
// each with its type as the app names it elsewhere: a manual round (D28), a KvK (`isKvkDay`, #806) or an
// Origin of the Curse. An event still ahead with no complete reading is "upcoming". A KvK says where it was
// fought (issue 941, D174).
import type { Dictionary } from "@/lib/copy";
import { foughtWords } from "@/lib/fought";
import { isKvkDay, serverDay, type ScheduleConfig } from "@/lib/schedule";

export const EVENTS_PER_PAGE = 25;

export type EventKind = "manual" | "kvk" | "originOfChaos";

/** The event is still ahead and has no complete reading (`homeEvent`'s data rule): the home page names it
 * "Next event" and /events marks it upcoming. */
export const isUpcoming = (
  e: { eventAtUtc: Date; snapshots: readonly { status: string }[] },
  now: Date,
) => e.eventAtUtc > now && !e.snapshots.some((s) => s.status === "complete");

/** An event's type: a manual round, a KvK or an Origin of the Curse. */
export const eventKind = (
  e: { manual: boolean; eventAtUtc: Date },
  cfg: Pick<ScheduleConfig, "SERVER_TZ">,
): EventKind =>
  e.manual ? "manual" : isKvkDay(serverDay(e.eventAtUtc, cfg)) ? "kvk" : "originOfChaos";

/** Where a KvK was fought in a public page's words (D174): "Attack on server 324", "Defence at home", "Server
 * 326" with only the server set; null with neither, since a public visitor cannot fill a blank side in. */
export function publicFought(
  e: { side: "attack" | "defence" | null; foughtOnServer: number | null },
  copy: Dictionary,
): string | null {
  const { fought: f } = copy;
  return foughtWords(
    { side: e.side, server: e.foughtOnServer },
    { attack: f.attack, defence: f.defence, notSet: null, notSetOn: f.server },
  );
}

/** A KvK's type with where it was fought, as the owner set it (D174): "KvK · Attack on server 324", "KvK ·
 * Defence at home", "KvK · Server 326" with only the server set, or "KvK" with neither (a public visitor cannot
 * fill a blank side in, so it is never named here); null for any other type. */
export function kvkFought(
  e: {
    manual: boolean;
    eventAtUtc: Date;
    side: "attack" | "defence" | null;
    foughtOnServer: number | null;
  },
  cfg: Pick<ScheduleConfig, "SERVER_TZ">,
  copy: Dictionary,
): string | null {
  if (eventKind(e, cfg) !== "kvk") return null;
  const words = publicFought(e, copy);
  return words === null ? copy.eventIndex.kvk : `${copy.eventIndex.kvk} · ${words}`;
}

/** One page of `events`, kept in their order; `asked` is clamped to the pages there are. */
export function eventIndexPage<
  E extends { manual: boolean; eventAtUtc: Date; snapshots: readonly { status: string }[] },
>(events: readonly E[], asked: number, cfg: Pick<ScheduleConfig, "SERVER_TZ">, now: Date) {
  const pages = Math.max(1, Math.ceil(events.length / EVENTS_PER_PAGE));
  const page = Math.min(Math.max(1, asked), pages);
  const rows = events
    .slice((page - 1) * EVENTS_PER_PAGE, page * EVENTS_PER_PAGE)
    .map((e) => ({ ...e, kind: eventKind(e, cfg), upcoming: isUpcoming(e, now) }));
  return { rows, page, pages };
}
