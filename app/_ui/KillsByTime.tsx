// Kills by time (officers' ask, 2026-11-28): members ranked by kills gained between two of an event's
// readings, its Start, a 15-minute sample or its End. The event page shows every tracked alliance's members
// in one list, 50 a page with a name search (`ServerKillsByTime`); the alliance page's member list takes the
// same range while it sorts by kills (`memberRange`, MembersExplorer). The URL holds the range
// (`?kills_from=…&kills_to=…`), checked against the event's readings (`pickRange`); anything else reads
// Start to End.
import Link from "next/link";

import { buttonClass } from "@/lib/brand/components/Button";
import type { Dictionary } from "@/lib/copy";
import {
  nearestUsable,
  pickRange,
  RANGE_PARAMS,
  rangePage,
  type KillsRange,
  type RangedMember,
  type RangeRead,
} from "@/lib/queries";
import { fill } from "@/lib/words";

import { hhmmOn, onTwoDays, type Clock } from "./format";
import { MEMBERS_ID } from "./member-views";
import { Num } from "./Num";
import { sharedKillsRange, sharedRangeReads } from "./public-reads";
import { RangeForm, type RangeChoice } from "./RangeForm";
import { LABEL } from "./StatTable";

export const KILLS_BY_TIME_ID = "kills-by-time";

const SEARCH = "kills_q";
const PAGE = "kills_page";

type Search = Record<string, string | string[] | undefined>;
type Range = { from: RangeRead; to: RangeRead };

/** `path?kills_from=…&kills_to=…[&more]#anchor`. */
const rangeHref = (
  path: string,
  range: { from: string; to: string },
  more: Record<string, string>,
  anchor: string,
) => {
  const q = new URLSearchParams({
    [RANGE_PARAMS.from]: range.from,
    [RANGE_PARAMS.to]: range.to,
    ...more,
  });
  return `${path}?${q}#${anchor}`;
};

/** An alliance's event page with this range, its member list sorted by ± Kills. */
const allianceHref = (eventId: number, unionId: number, range: { from: string; to: string }) =>
  rangeHref(`/events/${eventId}/alliances/${unionId}`, range, { sort: "killsDelta" }, MEMBERS_ID);

function labeler(reads: readonly RangeRead[], clock: Clock, copy: Dictionary) {
  const withDay = onTwoDays(clock, reads[0]?.at, reads.at(-1)?.at);
  return (r: RangeRead) => {
    const time = hhmmOn(clock, r.at, withDay);
    if (r.kind === "before") return `${copy.status.start} · ${time}`;
    if (r.kind === "after") return `${copy.status.end} · ${time}`;
    return time;
  };
}

/** The lines for a chosen reading `unionId` has no usable row at, each with the nearest reading it has on
 * that side of the range, as a link to the same list. */
function missingNotes(
  reads: readonly RangeRead[],
  { from, to }: Range,
  href: (from: string, to: string) => string,
  labelOf: (r: RangeRead) => string,
  copy: Dictionary,
): RangeChoice["notes"] {
  const c = copy.killsRange;
  const sides = [
    {
      side: from,
      near: nearestUsable(
        reads.filter((r) => r.at < to.at),
        from,
      ),
    },
    {
      side: to,
      near: nearestUsable(
        reads.filter((r) => r.at > from.at),
        to,
      ),
    },
  ];
  return sides
    .filter((s) => !s.side.usable)
    .map(({ side, near }) => ({
      text: fill(c.missing, { time: labelOf(side) }),
      ...(near && {
        link: {
          href: side === from ? href(near.key, to.key) : href(from.key, near.key),
          label: fill(c.nearest, { time: labelOf(near) }),
        },
      }),
    }));
}

/** The picker's options, the chosen range and its span line. */
function choiceOf(reads: readonly RangeRead[], range: Range, clock: Clock, copy: Dictionary) {
  const c = copy.killsRange;
  const labelOf = labeler(reads, clock, copy);
  const choice: RangeChoice = {
    options: reads.map((r) => ({
      key: r.key,
      label: r.usable ? labelOf(r) : fill(c.notRead, { time: labelOf(r) }),
    })),
    from: range.from.key,
    to: range.to.key,
    span: fill(c.span, { from: labelOf(range.from), to: labelOf(range.to), zone: clock.zone }),
    notes: [],
  };
  return { choice, labelOf };
}

const windowsNote = (data: KillsRange, copy: Dictionary) =>
  data.windows > 1 ? [{ text: fill(copy.killsRange.windows, { n: data.windows }) }] : [];

/** What the alliance page's member list needs for a range: the picker, and, for a range other than Start
 * to End, each member's kills gained and kills at the later reading (null: no figures for this range). */
export interface MemberRange {
  choice: RangeChoice;
  /** The member list's address and anchor, where the picker submits. */
  action: string;
  isDefault: boolean;
  data: {
    rows: Pick<RangedMember, "uid" | "name" | "kills" | "total" | "place">[];
    unpaired: { uid: number; name: string }[];
    total: number;
  } | null;
}

/** The alliance page's range; null until the event has two readings. */
export async function memberRange(
  eventId: number,
  unionId: number,
  search: Search,
  page: string,
  clock: Clock,
  copy: Dictionary,
): Promise<MemberRange | null> {
  const reads = await sharedRangeReads(eventId, unionId);
  const range = reads && pickRange(reads, search);
  if (!reads || !range) return null;
  const { choice, labelOf } = choiceOf(reads, range, clock, copy);
  const isDefault = range.from === reads[0] && range.to === reads.at(-1);
  const href = (from: string, to: string) =>
    rangeHref(page, { from, to }, { sort: "killsDelta" }, MEMBERS_ID);
  choice.notes = missingNotes(reads, range, href, labelOf, copy);
  const action = `${page}#${MEMBERS_ID}`;
  if (isDefault || choice.notes.length > 0) return { choice, action, isDefault, data: null };
  const data = await sharedKillsRange(eventId, range.from, range.to, unionId);
  if (data.alliances.length === 0) {
    choice.notes = [{ text: copy.killsRange.gap }];
    return { choice, action, isDefault, data: null };
  }
  choice.notes = windowsNote(data, copy);
  return {
    choice,
    action,
    isDefault,
    data: {
      rows: data.ranked.map(({ uid, name, kills, total, place }) => ({
        uid,
        name,
        kills,
        total,
        place,
      })),
      unpaired: data.unpaired.map(({ uid, name }) => ({ uid, name })),
      total: data.total,
    },
  };
}

function Figures({ items }: { items: [string, number][] }) {
  return (
    <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1">
      {items.map(([label, n]) => (
        <div key={label}>
          <dt className={LABEL}>{label}</dt>
          <dd className="text-xl font-medium tabular-nums">
            <Num n={n} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

function ServerRows({
  rows,
  eventId,
  range,
}: {
  rows: readonly RangedMember[];
  eventId: number;
  range: { from: string; to: string };
}) {
  if (rows.length === 0) return <p className="flex min-h-11 items-center text-ink/70">—</p>;
  return (
    <ol className="mt-2 divide-y divide-rule">
      {rows.map((m) => (
        <li key={m.uid} className="flex min-h-11 items-center gap-2 py-1">
          <span className={`w-9 shrink-0 tabular-nums ${LABEL}`}>{m.place}</span>
          <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2">
            <Link href={`/players/${m.uid}`} className="text-link name-fit min-w-0 max-w-full">
              {m.name}
            </Link>
            {m.tag && (
              <Link href={allianceHref(eventId, m.unionId, range)} className="text-link text-sm">
                [{m.tag}]
              </Link>
            )}
          </span>
          <span className="ml-auto shrink-0 text-sm font-medium tabular-nums">
            {m.kills > 0 && "+"}
            <Num n={m.kills} />
          </span>
        </li>
      ))}
    </ol>
  );
}

function Pager({
  page,
  pages,
  href,
  copy,
}: {
  page: number;
  pages: number;
  href: (n: number) => string;
  copy: Dictionary;
}) {
  if (pages < 2) return null;
  const c = copy.killsRange;
  const step = "text-link inline-flex min-h-11 min-w-11 items-center px-2";
  return (
    <nav className="mt-2 flex items-center justify-between gap-2 text-sm">
      {page > 1 ? (
        <Link href={href(page - 1)} className={step}>
          <span aria-hidden="true">‹&nbsp;</span>
          {c.previous}
        </Link>
      ) : (
        <span />
      )}
      <span className="tabular-nums">{fill(c.page, { page, pages })}</span>
      {page < pages ? (
        <Link href={href(page + 1)} className={step}>
          {c.next}
          <span aria-hidden="true">&nbsp;›</span>
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}

function NameSearch({
  path,
  range,
  q,
  copy,
}: {
  path: string;
  range: { from: string; to: string };
  q: string;
  copy: Dictionary;
}) {
  const c = copy.killsRange;
  return (
    <form
      method="get"
      action={`${path}#${KILLS_BY_TIME_ID}`}
      role="search"
      className="mt-3 flex gap-2"
    >
      <input type="hidden" name={RANGE_PARAMS.from} value={range.from} />
      <input type="hidden" name={RANGE_PARAMS.to} value={range.to} />
      <label className="min-w-0 flex-1">
        <span className="sr-only">{c.search}</span>
        <input
          type="search"
          name={SEARCH}
          defaultValue={q}
          maxLength={40}
          placeholder={c.search}
          className="drawn-field min-h-11 w-full min-w-0 px-3 text-base"
        />
      </label>
      <button type="submit" className={buttonClass("secondary")}>
        {c.searchAction}
      </button>
    </form>
  );
}

function Unread({
  data,
  eventId,
  range,
  copy,
}: {
  data: KillsRange;
  eventId: number;
  range: { from: string; to: string };
  copy: Dictionary;
}) {
  if (data.unread.length === 0) return null;
  return (
    <>
      <h3 className="mt-4 font-subhead text-display-sm">{copy.killsRange.unread}</h3>
      <ul className="mt-1 flex flex-wrap gap-x-4">
        {data.unread.map((a) => (
          <li key={a.unionId}>
            <Link
              href={allianceHref(eventId, a.unionId, range)}
              className="text-link inline-flex min-h-11 items-center"
            >
              {a.tag ? `[${a.tag}]` : (a.name ?? a.unionId)}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

/** The event page's section: every tracked alliance's members; nothing until the event has two readings. */
export async function ServerKillsByTime({
  eventId,
  path,
  search,
  clock,
  copy,
}: {
  eventId: number;
  /** The page's own address, without the query. */
  path: string;
  search: Search;
  clock: Clock;
  copy: Dictionary;
}) {
  const reads = await sharedRangeReads(eventId, null);
  const range = reads && pickRange(reads, search);
  if (!reads || !range) return null;
  const c = copy.killsRange;
  const data = await sharedKillsRange(eventId, range.from, range.to, null);
  const { choice } = choiceOf(reads, range, clock, copy);
  choice.notes = windowsNote(data, copy);
  const keys = { from: range.from.key, to: range.to.key };
  const q = typeof search[SEARCH] === "string" ? search[SEARCH].slice(0, 40) : "";
  const shown = rangePage(data.ranked, q, Number(search[PAGE]) || 1);
  const pageHref = (n: number) =>
    rangeHref(path, keys, { ...(q && { [SEARCH]: q }), [PAGE]: String(n) }, KILLS_BY_TIME_ID);
  return (
    <section aria-labelledby={KILLS_BY_TIME_ID}>
      <h2 id={KILLS_BY_TIME_ID} className="mb-2 mt-8 scroll-mt-20 font-subhead text-display-md">
        {c.serverTitle}
      </h2>
      <div className="drawn-card px-3 py-3 sm:px-4">
        <p className="mb-2 text-sm">{c.intro}</p>
        <RangeForm choice={choice} action={`${path}#${KILLS_BY_TIME_ID}`} copy={copy} />
        <Figures
          items={[
            [c.total, data.total],
            [c.counted, data.ranked.length],
            [c.alliancesCounted, data.alliances.length],
          ]}
        />
        <NameSearch path={path} range={keys} q={q} copy={copy} />
        {q && shown.matches === 0 ? (
          <p className="mt-2 flex min-h-11 items-center text-ink/70">{c.noMatch}</p>
        ) : (
          <ServerRows rows={shown.rows} eventId={eventId} range={keys} />
        )}
        <Pager page={shown.page} pages={shown.pages} href={pageHref} copy={copy} />
        {data.unpaired.length > 0 && (
          <p className="mt-2 text-sm text-ink/70">
            {fill(c.unpairedCount, { n: data.unpaired.length })}
          </p>
        )}
        <Unread data={data} eventId={eventId} range={keys} copy={copy} />
      </div>
    </section>
  );
}
