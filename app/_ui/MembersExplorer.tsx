"use client";

// The alliance page's member list (plan Phase 5c): the same StatTable, under three controls that read
// without English — sort chips (tap a figure; tap it again to flip the order), one might range on the
// roster's own steps, a name search, Joined / Left chips — and chips that show each active filter and clear
// it. The page's URL sets the first filter (`show=`, `sort=`), and the chips keep it in step, so the address
// is the link to share. The first TOP members show; "Show all" opens the rest. All data is already in the
// page; nothing is fetched. While it sorts by Kills or ± Kills, a From / To picker over the event's readings
// sits above it (Kills by time, 2026-11-28); a range other than Start to End shows compact rows of that
// range's kills (RangeMembers).
import { useMemo, useState, type ReactNode } from "react";

import { ROLE_TONE, RoleMark } from "@/lib/brand/components/RoleMark";
import { rankDelta } from "@/lib/compute";
import { type Dictionary } from "@/lib/copy";
import { fill } from "@/lib/words";

import type { MemberRange } from "./KillsByTime";
import { useCopy } from "./LocaleProvider";
import {
  CHANGE_SORTS,
  change,
  filterMembers,
  keepRange,
  killsUnknownAt,
  mightSteps,
  plainFilter,
  type MemberFilter,
  type MemberView,
  type SortKey,
} from "./member-views";
import { CHIP, keepInUrl, ShowChips, ShowReads, STATUS, useFilterFromUrl } from "./MemberShow";
import { MightRange } from "./MightRange";
import { Num } from "./Num";
import { PlayerAvatar } from "./Pictures";
import { RangeForm } from "./RangeForm";
import { RangeMembers } from "./RangeMembers";
import { ShowAllButton } from "./ShowFirst";
import { LABEL, StatTable, type StatMetric, type StatRow } from "./StatTable";
import { WindowsNote } from "./WindowsNote";

const TOP = 20;

const SORTS: { key: SortKey; label: (copy: Dictionary) => string }[] = [
  { key: "might", label: (c) => c.ledger.might },
  { key: "mightDelta", label: (c) => c.members.mightChange },
  { key: "kills", label: (c) => c.ledger.kills },
  { key: "killsDelta", label: (c) => c.members.killsChange },
  { key: "lv", label: (c) => c.ledger.level },
  { key: "name", label: (c) => c.members.byName },
];

type Field = "power" | "kills" | "lv";

/** `compared`: both rosters exist. Without it (the After has not run) there are no changes to show.
 * `sort`: the list's order, for the note on a kills change the ± Kills order counts from 0. `soFar`: the
 * latest reading stands in for an End that has not run; it has no level, so a level is the Start's. */
type Mode = { canDelta: boolean; compared: boolean; sort: SortKey; soFar?: boolean };

/** "Start unknown" or "End unknown" after a `—` kills change; "· counted as 0" while ± Kills orders the
 * list, which counts the unknown figure as 0 (D15 amendment, #692). */
function unknownKills(m: MemberView, mode: Mode, copy: Dictionary): Pick<StatMetric, "unknown"> {
  const side = killsUnknownAt(m, mode.canDelta);
  if (!side) return {};
  const end = mode.soFar ? copy.members.latestUnknown : copy.members.endUnknown;
  const text = side === "start" ? copy.members.startUnknown : end;
  // With several windows no unknown counts as 0 (D15, amendment of 2026-11-28).
  const asZero = mode.sort === "killsDelta" && m.gap === undefined;
  return { unknown: asZero ? `${text} · ${copy.members.countedAsZero}` : text };
}

/** No change to show: one roster, or a level so far. */
const isStill = (field: Field, mode: Mode) =>
  !mode.compared || (mode.soFar === true && field === "lv");

function metric(m: MemberView, label: string, field: Field, mode: Mode): StatMetric {
  const now = m.after ?? m.before;
  const still = isStill(field, mode);
  const from = m.before && m.after && mode.canDelta && !still ? { from: m.before[field] } : {};
  return {
    label,
    value: now?.[field] ?? null,
    ...from,
    delta: change(m, field, mode.canDelta),
    ...(still ? { noChange: true } : {}),
    base: field === "lv" ? null : (m.before?.[field] ?? null),
  };
}

export function toRow(m: MemberView, mode: Mode, copy: Dictionary): StatRow {
  const n = m.rank.after ?? m.rank.before;
  return {
    key: String(m.uid),
    href: `/players/${m.uid}`,
    rank: mode.compared
      ? { n, move: mode.canDelta ? rankDelta(m.rank.before, m.rank.after) : null }
      : { n },
    lead: m.role ? (
      <>
        <bdi>{m.name}</bdi> <RoleMark role={m.role} />
        <span className="sr-only">
          {" "}
          {m.role.kind === "officer" ? m.role.title : copy.leadership.leader}
        </span>
      </>
    ) : (
      m.name
    ),
    ...(m.role ? { tint: ROLE_TONE[m.role.kind].tint } : {}),
    icon: <PlayerAvatar uid={m.uid} photo={m} />,
    sub: (
      <>
        {m.status && (
          <span className={`font-medium ${STATUS[m.status].tone}`}>
            <span aria-hidden="true">{STATUS[m.status].sign} </span>
            {copy.members[m.status]}
          </span>
        )}
        {m.status && m.wasName && " · "}
        {m.wasName && fill(copy.ledger.was, { name: m.wasName })}
      </>
    ),
    metrics: [
      metric(m, copy.ledger.might, "power", mode),
      { ...metric(m, copy.ledger.kills, "kills", mode), ...unknownKills(m, mode, copy) },
      metric(m, copy.ledger.level, "lv", mode),
    ],
  };
}

function SortChips({
  f,
  set,
  compared,
}: {
  f: MemberFilter;
  set: (p: Partial<MemberFilter>) => void;
  compared: boolean;
}) {
  const copy = useCopy();
  return (
    <div
      role="group"
      aria-label={copy.members.sort}
      className="-mx-4 -my-2 flex gap-2 overflow-x-auto px-4 py-2 sm:-mx-2 sm:flex-wrap sm:px-2"
    >
      {SORTS.filter((s) => compared || !CHANGE_SORTS.includes(s.key)).map((s) => {
        const on = f.sort === s.key;
        return (
          <button
            key={s.key}
            type="button"
            aria-pressed={on}
            className={`${CHIP} ${on ? "bg-plum text-paper" : "text-plum"}`}
            onClick={() => set(on ? { desc: !f.desc } : { sort: s.key, desc: s.key !== "name" })}
          >
            {s.label(copy)}
            {on && (
              <>
                <span aria-hidden="true">{f.desc ? "↓" : "↑"}</span>
                <span className="sr-only">
                  {f.desc ? copy.members.highFirst : copy.members.lowFirst}
                </span>
              </>
            )}
          </button>
        );
      })}
    </div>
  );
}

function ActiveChips({
  f,
  steps,
  reset,
  set,
}: {
  f: MemberFilter;
  steps: number[];
  reset: () => void;
  set: (p: Partial<MemberFilter>) => void;
}) {
  const copy = useCopy();
  const ranged = f.lo > 0 || f.hi < steps.length - 1;
  const named = f.name.trim() !== "";
  if (!ranged && !named) return null;
  const chip = `${CHIP} text-plum`;
  return (
    <div className="flex flex-wrap gap-2">
      {named && (
        <button type="button" className={chip} onClick={() => set({ name: "" })}>
          <span aria-hidden="true">✕</span>
          <span className="sr-only">{copy.members.clear}</span> “{f.name.trim()}”
        </button>
      )}
      {ranged && (
        <button
          type="button"
          className={`${chip} tabular-nums`}
          onClick={() => set({ lo: 0, hi: steps.length - 1 })}
        >
          <span aria-hidden="true">✕</span>
          <span className="sr-only">{copy.members.clear}</span> {copy.ledger.might}{" "}
          <Num n={steps[f.lo] ?? null} /> – <Num n={steps[f.hi] ?? null} />
        </button>
      )}
      {ranged && named && (
        <button type="button" className={`${CHIP} text-ink/70`} onClick={reset}>
          {copy.members.clearAll}
        </button>
      )}
    </div>
  );
}

/** `Members 97 / 100`: people in the alliance now over what it holds at most (no capacity: just the
 * count). `shown`, only while a filter is on: how many of them the list keeps. */
export function MemberCount({
  count,
  capacity,
  shown,
}: {
  count: number;
  capacity: number | null;
  shown: number | null;
}) {
  const copy = useCopy();
  return (
    <p className="text-sm tabular-nums text-ink/70">
      <span className={LABEL}>{copy.ledger.members}</span> {count}
      {capacity !== null && ` / ${capacity}`}
      {shown !== null && <span> · {fill(copy.members.shown, { n: String(shown) })}</span>}
    </p>
  );
}

/** The arrival line while the list keeps the sort a War turnout or Kill share row opened it with. */
const whileArrived = (f: MemberFilter, arrival: ReactNode) =>
  f.sort === "killsDelta" && f.desc ? arrival : null;

/** The member table, with "Show all" while `more` members are hidden. `windows`: how many of the event's
 * windows its changes cover (D160). */
function FullList({
  rows,
  more,
  windows,
  showAll,
  copy,
}: {
  rows: StatRow[];
  more: number;
  windows: number;
  showAll: () => void;
  copy: Dictionary;
}) {
  return (
    <>
      <WindowsNote several={windows > 1} copy={copy} />
      <StatTable
        leadLabel={copy.ledger.member}
        columns={[copy.ledger.might, copy.ledger.kills, copy.ledger.level]}
        rows={rows}
        empty={copy.empty.noMembers}
        copy={copy}
      />
      {more > 0 && <ShowAllButton n={rows.length + more} onClick={showAll} />}
    </>
  );
}

/** While the list sorts by Kills or ± Kills: the range picker, then, for a range other than Start to End,
 * that range's rows in place of the list (`children`). */
function KillsRange({
  range,
  f,
  copy,
  children,
}: {
  /** Kills by time's range and, for one other than Start to End, its figures (`memberRange`). */
  range: MemberRange | null;
  f: MemberFilter;
  copy: Dictionary;
  children: ReactNode;
}) {
  const sort = killsSort(f);
  if (!range || !sort || range.isDefault) return children;
  // Another range with no figures (a reading missing): the picker's note says why, and no Start-to-End
  // card shows under its label.
  if (!range.data) return null;
  return (
    <RangeMembers
      data={range.data}
      toLabel={range.choice.toLabel}
      sort={sort}
      desc={f.desc}
      name={f.name}
      copy={copy}
    />
  );
}

const killsSort = (f: MemberFilter) =>
  f.sort === "kills" || f.sort === "killsDelta" ? f.sort : null;

/** The sort chips, then Kills by time's picker under them while the list sorts by Kills or ± Kills. */
function SortAndRange({
  range,
  f,
  set,
  compared,
  copy,
}: {
  range: MemberRange | null;
  f: MemberFilter;
  set: (p: Partial<MemberFilter>) => void;
  compared: boolean;
  copy: Dictionary;
}) {
  const sort = killsSort(f);
  return (
    <>
      <div className="min-w-0 sm:order-last sm:col-span-2">
        <SortChips f={f} set={set} compared={compared} />
      </div>
      {range && sort && (
        <div className="min-w-0 sm:order-last sm:col-span-2">
          <RangeForm choice={range.choice} action={range.action} keep={{ sort }} copy={copy} />
        </div>
      )}
    </>
  );
}

/** The list's filter, the members it keeps and whether it shows them all. New figures (a page that updates
 * itself) keep all three; a link to another filter starts over. */
function useMemberFilter(
  members: MemberView[],
  mode: { canDelta: boolean; compared: boolean },
  initial: Pick<MemberFilter, "show" | "sort" | "desc">,
) {
  const steps = useMemo(() => mightSteps(members), [members]);
  const plain = plainFilter(steps);
  const [f, setF] = useState<MemberFilter>({ ...plain, ...initial });
  const [seen, setSeen] = useState(steps);
  const [all, setAll] = useState(false);
  if (seen !== steps) {
    setSeen(steps);
    setF((was) => keepRange(was, seen, steps));
  }
  useFilterFromUrl(
    members,
    mode,
    f,
    (start) => {
      setF({ ...plain, ...start });
      setAll(false);
    },
    (filter) => setF((was) => ({ ...was, ...filter })),
  );
  const kept = useMemo(
    () => filterMembers(members, f, steps, mode.canDelta),
    [members, f, steps, mode.canDelta],
  );
  const set = (patch: Partial<MemberFilter>) => {
    const next = { ...f, ...patch };
    if (next.show !== f.show || next.sort !== f.sort) keepInUrl(next);
    setF(next);
  };
  const filtered = f.name.trim() !== "" || f.lo > 0 || f.hi < steps.length - 1 || f.show !== "";
  return { f, set, steps, plain, kept, all, setAll, filtered };
}

/** The "So far" line over the list, or none while the range picker, with its own, is shown. */
const listLine = (range: MemberRange | null, f: MemberFilter, soFar: ReactNode) =>
  range && killsSort(f) ? null : soFar;

export function MembersExplorer({
  members,
  canDelta,
  compared,
  capacity,
  initial,
  reads,
  range,
  soFar = null,
  windows,
  arrival = null,
}: {
  range: MemberRange | null;
  /** The line over the list while the event has no End (`SoFarLine`); a range has its own. */
  soFar?: ReactNode;
  /** How many of the event's windows the changes cover (D160); 1 with no changes. */
  windows: number;
  /** The line saying which chart opened the list sorted by ± Kills (D158 rule 7 (d)); shown only while
   * the list keeps that sort, most first. */
  arrival?: ReactNode;
  members: MemberView[];
  canDelta: boolean;
  /** Both rosters exist; otherwise the list is the one roster there is, with no changes. */
  compared: boolean;
  /** The most members the alliance can hold, as the upstream reports it; null when not stored. */
  capacity: number | null;
  /** The filter the page's URL asks for (`filterFromUrl`). */
  initial: Pick<MemberFilter, "show" | "sort" | "desc">;
  /** When the Start and End member lists were read, as the page writes them; for the Joined / Left line. */
  reads: { from: string; to: string; soFar: boolean };
}) {
  const copy = useCopy();
  const { f, set, steps, plain, kept, all, setAll, filtered } = useMemberFilter(
    members,
    { canDelta, compared },
    initial,
  );
  const shown = all ? kept : kept.slice(0, TOP);
  const mode = { canDelta, compared, sort: f.sort, soFar: reads.soFar };
  // No Joined / Left against a stale side (REVIEW item 1), nor with one roster (D32).
  const shows = canDelta && compared && members.some((m) => m.status !== "");
  return (
    <div>
      {whileArrived(f, arrival)}
      {listLine(range, f, soFar)}
      <div className="mb-3 grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end">
        <input
          className="drawn-field min-h-11 w-full px-3 text-base"
          type="search"
          placeholder={copy.members.search}
          aria-label={copy.members.search}
          value={f.name}
          onChange={(e) => set({ name: e.target.value })}
        />
        <SortAndRange range={range} f={f} set={set} compared={compared} copy={copy} />
        <MightRange f={f} steps={steps} set={set} />
        {shows && (
          <div className="sm:col-span-2">
            <ShowChips f={f} set={set} members={members} />
          </div>
        )}
      </div>
      <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-2">
        <MemberCount
          count={members.filter((m) => m.status !== "left").length}
          capacity={capacity}
          shown={filtered ? kept.length : null}
        />
        <ActiveChips f={f} steps={steps} reset={() => set(plain)} set={set} />
      </div>
      <ShowReads show={f.show} reads={reads} />
      <KillsRange range={range} f={f} copy={copy}>
        <FullList
          rows={shown.map((m) => toRow(m, mode, copy))}
          more={kept.length - shown.length}
          showAll={() => setAll(true)}
          {...{ windows, copy }}
        />
      </KillsRange>
    </div>
  );
}
