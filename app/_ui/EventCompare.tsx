// Event vs event (D57, issue 177): the player page's `history-row` turned on alliances. One card per alliance
// (per member in one alliance's view), a line per event: the event's date and ledger rank on the left,
// then each figure's change during that event (Before → After). Details holds the reference values from
// the first event to the second. Below 640 px a card holding a table with a column per event (D158 rule 6);
// from 640 px a table row whose name spans both lines.
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";

import { changeDifference } from "@/lib/compute";
import { type Dictionary } from "@/lib/copy";
import type { AllianceComparison, AllianceEventFigures, EventComparison } from "@/lib/queries";
import type { LaterStart } from "@/lib/queries/window-starts";
import { fill } from "@/lib/words";

import { compareHref } from "./ComparePicker";
import { DetailTable } from "./DetailLines";
import { joinedText, leftText, allianceLabel, type Clock } from "./format";
import { kvkPart, lateStartOf, type KvkGains } from "./kills-context";
import { KvkPartLine } from "./KillsContext";
import { Delta, Num, Rank, Ratio } from "./Num";
import { AllianceBadge } from "./Pictures";
import { LABEL, MoreBar } from "./StatTable";
import { FreshDots, type FreshState } from "./Status";
import { WindowsNote } from "./WindowsNote";

export const MUTED = "text-ink/70";
export const NAME =
  "text-link text-link-stretch min-w-0 name-fit font-subhead text-display-sm leading-tight";
type Event = EventComparison["a"];

/** ≥ 640 px: name · line head · one column per figure, shared by the header and every row. */
const gridOf = (figures: number) =>
  ({
    "--cols": `minmax(0,1.6fr) minmax(0,0.7fr) repeat(${figures},minmax(0,1fr))`,
  }) as CSSProperties;

/** The line's head: the event's date, with the time when both events fall on one day. */
export function eventHead(e: Event, other: Event, clock: Clock) {
  const day = clock.day(e.eventAtUtc);
  return day === clock.day(other.eventAtUtc) ? `${day} ${clock.hhmm(e.eventAtUtc)}` : day;
}

export function CompareHeader({ lead, columns }: { lead: string; columns: string[] }) {
  return (
    <div
      style={gridOf(columns.length)}
      className={`hidden border-b border-rule px-3 pb-1 sm:grid sm:grid-cols-[var(--cols)] sm:gap-x-3 ${LABEL}`}
    >
      <span className="col-span-2">{lead}</span>
      {columns.map((c) => (
        <span key={c} className="text-right">
          {c}
        </span>
      ))}
    </div>
  );
}

interface Line {
  key: string;
  head: ReactNode;
  cells: ReactNode[];
  /** The difference line (UX review N8): set off by a hairline; below 640 px `label` heads its column in
   * place of `head`. */
  label?: string;
  /** Below 640 px under the line's column head (the player's alliance, issue 199). From 640 px the caller
   * puts it in `head`. */
  above?: ReactNode;
}

/** Below 640 px (D158 rule 6): one row per figure and one column per line, so the two events' changes and
 * their difference sit side by side. The difference column is set off by a hairline. */
function LinesTable({ columns, lines }: { columns: string[]; lines: Line[] }) {
  const rule = (l: Line) => (l.label ? "border-l border-rule" : "");
  return (
    <table className="col-span-full w-full table-fixed border-collapse text-sm tabular-nums sm:hidden">
      <thead>
        <tr className="border-b border-rule">
          <td className="w-[22%]" />
          {lines.map((l) => (
            <th
              key={l.key}
              scope="col"
              // `*:items-end`: a head that stacks the date and the rank keeps both on the column's right edge.
              className={`py-1 pl-2 text-right align-bottom text-xs font-normal *:items-end ${MUTED} ${rule(l)}`}
            >
              {l.label ?? l.head}
              {l.above && <span className="mt-1 flex min-w-0 flex-col gap-0.5">{l.above}</span>}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {columns.map((c, row) => (
          <tr key={c} className="border-b border-rule last:border-0">
            <th scope="row" className={`py-1 text-left align-top ${LABEL}`}>
              {c}
            </th>
            {lines.map((l) => (
              <td key={l.key} className={`py-1 pl-2 text-right align-top ${rule(l)}`}>
                {l.cells[row]}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** One card / row: the name, then below 640 px a table with a column per event (`LinesTable`); from 640 px
 * one line per event, and the name cell spans every line (issue 233), so each line starts in the head column. */
export function CompareCard({
  name,
  columns,
  lines,
  more,
}: {
  name: ReactNode;
  columns: string[];
  lines: Line[];
  more?: ReactNode;
}) {
  return (
    <li
      style={gridOf(columns.length)}
      className="stat-card relative mb-3 grid grid-cols-1 items-baseline gap-x-3 gap-y-1 border border-rule p-3 sm:mb-0 sm:grid-cols-[var(--cols)] sm:border-0 sm:border-b sm:py-2"
    >
      <div
        className={`mb-1 flex items-center gap-2 border-b border-rule pb-2 sm:mb-0 sm:border-0 sm:pb-0 ${lines.length === 3 ? "sm:row-span-3" : "sm:row-span-2"}`}
      >
        {name}
      </div>
      <LinesTable columns={columns} lines={lines} />
      {lines.map((l) => {
        const rule = l.label ? "sm:border-t sm:border-rule sm:pt-1" : "";
        return (
          <div key={l.key} className="hidden sm:contents">
            <span className={`text-xs tabular-nums ${MUTED} ${rule}`}>{l.head}</span>
            {l.cells.map((c, i) => (
              <span key={i} className={`text-right text-sm tabular-nums ${rule}`}>
                {c}
              </span>
            ))}
          </div>
        );
      })}
      {more}
    </li>
  );
}

export const dash = (key: string) => (
  <span key={key} className={MUTED}>
    —
  </span>
);

/** Might, Kills, Members changed during one event; the `*` when Might or Kills fell while members left. */
function allianceCells(f: AllianceEventFigures | null): ReactNode[] {
  if (!f) return [dash("m"), dash("k"), dash("n")];
  const fell = (d: number | null | undefined) => (d ?? 0) < 0 && (f.members.left ?? 0) > 0;
  return [
    <Delta
      key="m"
      delta={f.change?.power ?? null}
      base={f.opening.power}
      stack
      memberMark={fell(f.change?.power)}
    />,
    <Delta
      key="k"
      delta={f.change?.kills ?? null}
      base={f.opening.kills}
      stack
      memberMark={fell(f.change?.kills)}
    />,
    <Delta key="n" delta={f.members.change} base={null} />,
  ];
}

/** One difference: the second change minus the first, then `3.1×` when both went the same way (issue
 * 473). No percent: a percent of a change read as nonsense ("−314.2%"). */
export function Difference({ d }: { d: { delta: number; ratio: number | null } }) {
  return (
    <>
      <Delta delta={d.delta} base={null} />
      {d.ratio !== null && (
        <span className="block">
          <Ratio ratio={d.ratio} />
        </span>
      )}
    </>
  );
}

/** The difference line's cells: the second event's change minus the first's, `—` when either is missing. */
export function differenceCells(pairs: [number | null | undefined, number | null | undefined][]) {
  return pairs.map(([first, second], i) => {
    const d = changeDifference(first, second);
    return d ? <Difference key={i} d={d} /> : dash(String(i));
  });
}

/** The difference line's words: `Oct 31 vs Oct 24`, the second event first. */
export const versus = (data: Pick<EventComparison, "a" | "b">, clock: Clock, copy: Dictionary) =>
  fill(copy.compare.versus, {
    a: eventHead(data.b, data.a, clock),
    b: eventHead(data.a, data.b, clock),
  });

/** The windows note beside the two events' changes; it names the event when only one has several windows. */
export function CompareWindowsNote({
  data: { a, b },
  clock,
  copy,
}: {
  data: Pick<EventComparison, "a" | "b">;
  clock: Clock;
  copy: Dictionary;
}) {
  const [own, other] = a.several ? [a, b] : [b, a];
  const event = other.several ? undefined : eventHead(own, other, clock);
  return <WindowsNote several={own.several} event={event} copy={copy} />;
}

/** The worst side of either event, as the row's one mark (only when something is wrong). */
function worstMark(r: AllianceComparison, copy: Dictionary) {
  const sides = [r.a?.before, r.a?.after, r.b?.before, r.b?.after].flatMap((s) =>
    s ? [{ ...s, updatedAt: null } satisfies FreshState] : [],
  );
  const worst = sides.find((s) => s.failed) ?? sides.find((s) => !s.isFresh) ?? null;
  return <FreshDots before={worst} after={null} copy={copy} />;
}

/** Details: each figure's reference value in the first event → in the second, and who joined or left. */
function betweenDetail(
  r: AllianceComparison,
  data: EventComparison,
  clock: Clock,
  copy: Dictionary,
) {
  const l = copy.ledger;
  const ref = (f: AllianceEventFigures | null, k: "power" | "kills" | "members") =>
    f?.reference?.[k] ?? null;
  const change = (k: "power" | "kills" | "members") => {
    const [x, y] = [ref(r.a, k), ref(r.b, k)];
    return r.between && x !== null && y !== null ? y - x : null;
  };
  const row = (label: string, k: "power" | "kills" | "members", note?: string) => ({
    label,
    from: <Num n={ref(r.a, k)} />,
    to: <Num n={ref(r.b, k)} />,
    change: <Delta delta={change(k)} base={k === "members" ? null : ref(r.a, k)} />,
    note,
  });
  const moved =
    r.between && `${joinedText(r.between.joined, copy)} · ${leftText(r.between.left, copy)}`;
  return (
    <>
      <p className={`mb-1 text-xs ${MUTED}`}>{copy.compare.between}</p>
      <DetailTable
        from={eventHead(data.a, data.b, clock)}
        to={eventHead(data.b, data.a, clock)}
        rows={[
          row(l.might, "power"),
          row(l.kills, "kills"),
          row(l.members, "members", moved || undefined),
        ]}
      />
    </>
  );
}

const rankHead = (head: string, f: AllianceEventFigures | null) => (
  <span className="flex flex-col">
    <span className="font-medium text-ink">{head}</span>
    <Rank n={f?.rank.n ?? null} move={f?.rank.move ?? null} />
  </span>
);

/** Under the card, per event: a Start read after the event or its window began (issues 960, 1123), and each
 * KvK's part of its kills gain from the KvK's own time when that gain is known (issue 924). */
function KvkParts({
  r,
  data,
  kvk,
  later,
  clock,
  copy,
}: {
  r: AllianceComparison;
  data: EventComparison;
  kvk: Record<"a" | "b", KvkGains | undefined> | undefined;
  later: Record<"a" | "b", readonly LaterStart[]> | undefined;
  clock: Clock;
  copy: Dictionary;
}) {
  const parts = (["a", "b"] as const).flatMap((k) => {
    const part =
      !kvk || r[k]?.change?.kills == null ? null : kvkPart(kvk[k], r.unionId, clock, copy);
    const late = later
      ? lateStartOf(r[k]?.startAt, data[k], later[k], r.unionId, clock, copy)
      : null;
    return part || late ? [{ k, part, late }] : [];
  });
  if (parts.length === 0) return null;
  return (
    <ul className={`col-span-full mt-1 text-xs ${MUTED}`}>
      {parts.map(({ k, part, late }) => (
        <li key={k}>
          {eventHead(data[k], data[k === "a" ? "b" : "a"], clock)}: {late}
          {part && (
            <span className={late ? "block" : ""}>
              <KvkPartLine kvk={part} copy={copy} />
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

export function AllianceCompareCard({
  r,
  data,
  kvk,
  later,
  linked,
  clock,
  copy,
}: {
  r: AllianceComparison;
  data: EventComparison;
  /** Each event's KvK part of the kills gain (issue 924, `loadKvkGains`); absent: none. */
  kvk?: Record<"a" | "b", KvkGains | undefined>;
  /** Each event's later-window Starts (issue 1123, `loadLaterStarts`); absent: no late-Start line. */
  later?: Record<"a" | "b", readonly LaterStart[]> | undefined;
  /** The list links each alliance to its members view; that view itself does not. */
  linked: boolean;
  clock: Clock;
  copy: Dictionary;
}) {
  const label = allianceLabel(r.tag, r.name);
  const l = copy.ledger;
  return (
    <CompareCard
      name={
        <>
          <AllianceBadge badgeId={r.badgeId} />
          {linked ? (
            <Link href={compareHref(data.a.id, data.b.id, r.unionId)} className={NAME}>
              {label}
            </Link>
          ) : (
            <span className="min-w-0 name-fit font-subhead text-display-sm leading-tight">
              {label}
            </span>
          )}
        </>
      }
      columns={[l.might, l.kills, l.members]}
      lines={[
        ...(["a", "b"] as const).map((k) => ({
          key: k,
          head: rankHead(eventHead(data[k], data[k === "a" ? "b" : "a"], clock), r[k]),
          cells: allianceCells(r[k]),
        })),
        {
          key: "diff",
          label: versus(data, clock, copy),
          head: <span className="hidden sm:inline">{versus(data, clock, copy)}</span>,
          cells: differenceCells([
            [r.a?.change?.power, r.b?.change?.power],
            [r.a?.change?.kills, r.b?.change?.kills],
            [r.a?.members.change, r.b?.members.change],
          ]),
        },
      ]}
      more={
        <>
          <KvkParts {...{ r, data, kvk, later, clock, copy }} />
          <MoreBar
            row={{
              key: String(r.unionId),
              lead: null,
              metrics: [],
              summary: worstMark(r, copy),
              detail: betweenDetail(r, data, clock, copy),
            }}
            copy={copy}
          />
        </>
      }
    />
  );
}
