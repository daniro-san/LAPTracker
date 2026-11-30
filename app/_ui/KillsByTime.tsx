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
  completeRange,
  type RangeRead,
  pickRange,
  RANGE_PARAMS,
  rangePage,
  type EventProgress,
  type KillsRange,
  type PickedRange,
  type RangedMember,
} from "@/lib/queries";
import { fill } from "@/lib/words";

import { CoverageNote } from "./CoverageNote";
import { loadSoFar } from "./event-page";
import type { Clock } from "./format";
import { choiceOf, kvkOf, missingNotes } from "./kills-range-choice";
import { MEMBERS_ID } from "./member-views";
import { Num } from "./Num";
import { sharedEventAllianceLabels, sharedKillsRange, sharedRangeReads } from "./public-reads";
import { Figures, notCountedText, RangeForm, RangeNotes, type RangeChoice } from "./RangeForm";
import { notInNewest } from "./SoFar";
import { LABEL } from "./StatTable";

export const KILLS_BY_TIME_ID = "kills-by-time";

const SEARCH = "kills_q";
const PAGE = "kills_page";

type Search = Record<string, string | string[] | undefined>;

/** A chosen range, search or page of Kills by time: such a view is not indexed (event and alliance pages). */
export const killsRangeIn = (sp: Search) =>
  [RANGE_PARAMS.from, RANGE_PARAMS.to, SEARCH, PAGE].some((k) => sp[k] !== undefined);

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

/** A live range of one alliance that the newest reading left out: it runs to the alliance's own latest one. */
const notInNote = (
  progress: EventProgress | null,
  { to, toKey }: PickedRange,
  clock: Clock,
  copy: Dictionary,
) => {
  const text = progress && toKey !== to.key ? notInNewest(progress, to.at, clock, copy) : null;
  return text ? [{ text }] : [];
};

/** The windows note under the picker, in an event with several windows (as `WindowsNote`). */
const windowsNote = (read: { several?: true }, copy: Dictionary) =>
  read.several ? [{ text: copy.killsRange.windows }] : [];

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
    total: KillsRange["total"];
    /** The event has several windows; absent with one. */
    several?: true;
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
  const [kvk, progress] = await Promise.all([kvkOf(eventId), loadSoFar(eventId)]);
  const { choice, labelOf } = choiceOf(reads, range, kvk, progress, clock, copy);
  const { isDefault } = choice;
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
  choice.notes = [...notInNote(progress, range, clock, copy), ...windowsNote(range.from, copy)];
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
      ...(range.from.several && { several: true }),
    },
  };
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
            <Link href={`/players/${m.uid}`} className="text-link name-fit min-w-0 max-w-full py-3">
              {m.name}
            </Link>
            {m.tag && (
              <Link
                href={allianceHref(eventId, m.unionId, range)}
                className="text-link inline-flex min-h-11 items-center px-2 text-sm"
              >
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

/** Each alliance's "[TAG]", else its name or id. */
const tagOf = (a: { unionId: number; tag: string | null; name: string | null }) =>
  a.tag ? `[${a.tag}]` : (a.name ?? String(a.unionId));

/** Members not in both readings, as a short list behind their count (names link to the player). */
function Unpaired({
  data,
  several,
  copy,
}: {
  data: KillsRange;
  several: boolean;
  copy: Dictionary;
}) {
  if (data.unpaired.length === 0) return null;
  return (
    <details className="mt-3">
      <summary className="details-bar flex min-h-11 items-center text-sm text-ink/70">
        {notCountedText(data.unpaired.length, several, copy)}
      </summary>
      <ul className="divide-y divide-rule">
        {data.unpaired.map((m) => (
          <li key={m.uid} className="flex items-center justify-between gap-2">
            <Link href={`/players/${m.uid}`} className="text-link name-fit min-w-0 py-3">
              {m.name}
            </Link>
            <span className="text-sm text-ink/70">{m.tag && `[${m.tag}]`} —</span>
          </li>
        ))}
      </ul>
    </details>
  );
}

/** Before the search and the list: the alliances the range lacks, with the latest range that has each one,
 * when there is one. Its figures are read first: a row between its windows can be missing (D160). */
async function Covered({
  data,
  eventId,
  reads,
  range,
  path,
  labelOf,
  copy,
}: {
  data: KillsRange;
  eventId: number;
  reads: readonly RangeRead[];
  range: PickedRange;
  path: string;
  labelOf: (r: RangeRead) => string;
  copy: Dictionary;
}) {
  const { coverage } = data;
  if (!coverage || (coverage.expected !== null && coverage.missing.length === 0)) return null;
  const labels = await sharedEventAllianceLabels(eventId);
  const tags = new Map(labels.flatMap((a) => (a.tag ? [[a.id, a.tag] as const] : [])));
  const full = completeRange(reads, range);
  const whole = full && (await sharedKillsRange(eventId, full.from, full.to, null)).coverage;
  const link = full && whole?.expected != null && whole.missing.length === 0 ? full : null;
  return (
    <CoverageNote coverage={coverage} tags={tags} copy={copy}>
      {link && (
        <Link
          href={rangeHref(path, { from: link.from.key, to: link.to.key }, {}, KILLS_BY_TIME_ID)}
          prefetch={false}
          className="text-link inline-flex min-h-11 items-center font-medium"
        >
          {fill(copy.ledger.coverageLatest, {
            from: labelOf(link.from),
            to: labelOf(link.to),
          })}
        </Link>
      )}
    </CoverageNote>
  );
}

async function Unread({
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
  const c = copy.killsRange;
  // An alliance whose reads both failed has no tag there: its newest one names it.
  const labels = new Map((await sharedEventAllianceLabels(eventId)).map((a) => [a.id, a]));
  return (
    <>
      <h3 className="mt-4 font-subhead text-display-sm">{c.unread}</h3>
      <p className="text-sm text-ink/70">{c.unreadNote}</p>
      <ul className="mt-1 flex flex-wrap gap-x-4">
        {data.unread.map((a) => {
          const known = a.tag || a.name ? a : labels.get(a.unionId);
          const tag = known?.tag ? `[${known.tag}]` : (known?.name ?? String(a.unionId));
          return (
            <li key={a.unionId}>
              <Link
                href={allianceHref(eventId, a.unionId, range)}
                className="text-link inline-flex min-h-11 items-center tabular-nums"
              >
                {a.members === null ? tag : fill(c.unreadMembers, { tag, n: a.members })}
              </Link>
            </li>
          );
        })}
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
  const [kvk, progress] = await Promise.all([kvkOf(eventId), loadSoFar(eventId)]);
  const { choice, labelOf } = choiceOf(reads, range, kvk, progress, clock, copy);
  choice.notes = windowsNote(range.from, copy);
  const several = range.from.several === true;
  // With several windows an alliance that was read can have no member with known kills (D15).
  const ranked = new Set(data.ranked.map((m) => m.unionId));
  const out = several ? data.alliances.filter((a) => !ranked.has(a.unionId)) : [];
  const keys = { from: choice.from, to: choice.to };
  const q = typeof search[SEARCH] === "string" ? search[SEARCH].slice(0, 40) : "";
  const shown = rangePage(data.ranked, q, Number(search[PAGE]) || 1);
  const pageHref = (n: number) =>
    rangeHref(path, keys, { ...(q && { [SEARCH]: q }), [PAGE]: String(n) }, KILLS_BY_TIME_ID);
  return (
    <section aria-labelledby={KILLS_BY_TIME_ID}>
      <h2 id={KILLS_BY_TIME_ID} className="mb-2 mt-8 scroll-mt-20 font-subhead text-display-md">
        {c.serverTitle}
      </h2>
      <div className="drawn-card max-w-2xl px-3 py-3 sm:px-4">
        <p className="mb-2 text-sm">{c.intro}</p>
        <RangeForm choice={choice} action={`${path}#${KILLS_BY_TIME_ID}`} copy={copy} />
        <Covered {...{ data, eventId, reads, range, path, labelOf, copy }} />
        <Figures
          items={[
            [c.total, data.total],
            [c.counted, data.ranked.length],
            [c.alliancesCounted, data.alliances.length - out.length],
          ]}
        />
        {out.length > 0 && (
          <p className="text-sm text-ink/70">
            {fill(copy.ledger.noTotal, { list: out.map(tagOf).join(", ") })}
          </p>
        )}
        <RangeNotes unpaired={0} isDefault={choice.isDefault} several={several} copy={copy} />
        <NameSearch path={path} range={keys} q={q} copy={copy} />
        {q && shown.matches === 0 ? (
          <p className="mt-2 flex min-h-11 items-center text-ink/70">{c.noMatch}</p>
        ) : (
          <ServerRows rows={shown.rows} eventId={eventId} range={keys} />
        )}
        <Pager page={shown.page} pages={shown.pages} href={pageHref} copy={copy} />
        <Unpaired data={data} several={several} copy={copy} />
        <Unread data={data} eventId={eventId} range={keys} copy={copy} />
      </div>
    </section>
  );
}
