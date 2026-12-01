// One alliance's row of the event ledger (plan Phase 5): its figures, marks and Details, as `StatTable` shows
// them.
import type { NameHistoryEntry } from "@/lib/compute";
import { type Dictionary } from "@/lib/copy";
import type { getEventPage } from "@/lib/queries/event-page";
import { asOfText, trackerTime } from "@/lib/tracker-time";
import { fill } from "@/lib/words";

import { publicAsOf } from "./AsOf";
import { DetailTable, figureRows } from "./DetailLines";
import { withSinceLast, type AllianceCell, type ComparisonRow } from "./event-rows";
import { allianceLabel, rowAnchor, type Clock } from "./format";
import { AllianceBadge } from "./Pictures";
import { type StatRow } from "./StatTable";
import { FreshDots, SideHead, type FreshState } from "./Status";

type Page = NonNullable<Awaited<ReturnType<typeof getEventPage>>["page"]>;

export const fresh = (c: AllianceCell | undefined): FreshState | null =>
  c ? { isFresh: c.isFresh, updatedAt: c.sourceUpdatedAt, failed: c.failed } : null;

/** The full figures behind the simple card (DESIGN.md `details-table`): one table whose heads are the two
 * snapshot times, then the name history. */
function RowDetail({
  r,
  history,
  clock,
  copy,
}: {
  r: ComparisonRow;
  history: NameHistoryEntry[] | undefined;
  clock: Clock;
  copy: Dictionary;
}) {
  return (
    <>
      <DetailTable
        corner={clock.zone}
        from={<SideHead s={fresh(r.before)} clock={clock} copy={copy} />}
        to={
          r.after ? (
            <SideHead s={fresh(r.after)} clock={clock} copy={copy} />
          ) : r.soFarAt ? (
            clock.hhmm(r.soFarAt)
          ) : null
        }
        rows={figureRows(r.metrics, r.ranks, copy.ledger.ranking)}
      />
      {history && history.length > 1 && (
        <ul className="mt-2 text-ink/70">
          {history.map((h) => (
            <li key={`${h.tag}|${h.name}`}>
              <bdi>{allianceLabel(h.tag, h.name)}</bdi> · {clock.day(h.firstSeen)} –{" "}
              {clock.day(h.lastSeen)}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** The row with its "since" line under each figure when it changed a lot since the previous event (issue
 * 473). The figures shown are the End's, or the Start's when the End failed. */
export function sinceLast(
  r: ComparisonRow,
  previous: Page["previous"],
  clock: Clock,
  copy: Dictionary,
): ComparisonRow {
  if (!previous) return r;
  const shown = r.after && !r.after.failed ? r.after : r.before;
  const label = fill(copy.ledger.sinceLast, { date: clock.day(previous.at) });
  const fresh = shown?.isFresh === true && !shown.failed;
  return { ...r, metrics: withSinceLast(r.metrics, previous.rows.get(r.unionId), fresh, label) };
}

/** Under the name: the earlier name, and while there is no End the time of figures older than `newest`. */
function subOf(r: ComparisonRow, newest: Date | null, clock: Clock, copy: Dictionary) {
  const was =
    r.formerly && fill(copy.ledger.was, { name: allianceLabel(r.formerly.tag, r.formerly.name) });
  const older =
    r.soFarAt && newest && r.soFarAt < newest
      ? asOfText({ at: r.soFarAt }, clock, publicAsOf(copy), newest)
      : null;
  return [was, older].filter(Boolean).join(" · ") || null;
}

export function toStatRow(
  eventId: number,
  r: ComparisonRow,
  newest: Date | null,
  history: NameHistoryEntry[] | undefined,
  clock: Clock,
  copy: Dictionary,
): StatRow {
  // The After failed, or the others have readings so far and this row has none (`newest`): the card keeps the
  // Before figures and names their time instead of a bare `—`.
  const onlyBefore = r.after?.failed || (newest !== null && !r.soFarAt);
  const beforeTime = onlyBefore ? r.before?.sourceUpdatedAt : null;
  const at = trackerTime(beforeTime, clock, newest ?? beforeTime);
  return {
    key: String(r.unionId),
    anchor: rowAnchor(r.unionId),
    href: `/events/${eventId}/alliances/${r.unionId}`,
    members: `/events/${eventId}/alliances/${r.unionId}`,
    rank: { n: r.rank, move: r.rank === null ? null : r.ranks.might.move },
    lead: allianceLabel(r.tag, r.name),
    icon: <AllianceBadge badgeId={r.after?.badgeId ?? r.before?.badgeId} />,
    sub: subOf(r, newest, clock, copy),
    metrics: at ? r.metrics.map((m) => (m.value === null ? m : { ...m, at })) : r.metrics,
    summary: <FreshDots before={fresh(r.before)} after={fresh(r.after)} copy={copy} />,
    detail: <RowDetail r={r} history={history} clock={clock} copy={copy} />,
  };
}
