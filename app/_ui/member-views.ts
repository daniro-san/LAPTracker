// Both rosters of an alliance merged by uid for the member table (plan Phase 5c), with each member's
// ledger rank by might inside the alliance in each roster (Phase 5e), and the member filter's rules:
// sort by one figure, a might range picked on the roster's own steps, a name search, joined or left only.
import { killsGain, knownKills, rankBy, rosterDiff } from "@/lib/compute";
import type { GainStatus, OwnList } from "@/lib/kills";
import type { MemberRow, Role } from "@/lib/queries";
import type { MemberGap } from "@/lib/queries/windows";

type Stats = { power: number | null; kills: number | null; lv: number | null };

export interface MemberView {
  uid: number;
  name: string;
  hasAvatar: boolean;
  frameId: number | null;
  wasName: string | null;
  status: "joined" | "left" | "";
  before: Stats | null;
  after: Stats | null;
  /** For a member in both rosters of an event with several windows: their readings between the windows, so
   * their change is the sum of the windows' (D160); null, and no change, when one of them lacks them. */
  gap?: MemberGap | null;
  /** Ledger rank by might inside the alliance, in each roster. */
  rank: { before: number | null; after: number | null };
  /** R5 leader or titled R4 officer, from the roster the member is shown from; null otherwise. */
  role: Role | null;
  /** D173's kills gained (issue 929): the ± Kills figure and its order from the alliance's own list
   * (`ownMembers`); absent while `D173_FIGURES_ON` is off, and then today's rule holds. */
  killsGained?: KillsGained;
}

/** A member's known gain (null: unknown, never 0), their place in `ownMembers`' order, and their status. */
export interface KillsGained {
  gain: number | null;
  order: number;
  status: GainStatus | null;
}

const stat = (m: MemberRow | undefined) =>
  m ? { power: m.power, kills: m.kills, lv: m.lv } : null;

const mightRanks = (roster: MemberRow[]) => rankBy(roster.map((m) => [m.uid, m.power] as const));

/** Both rosters hold members, so they can be compared. An empty one means its phase has not run (or failed). */
export const canCompare = (before: MemberRow[], after: MemberRow[]) =>
  before.length > 0 && after.length > 0;

/** The one roster there is, as the current roster: no joined / left status and no earlier figures. */
function singleRoster(roster: MemberRow[], side: "before" | "after"): MemberView[] {
  const ranks = mightRanks(roster);
  return roster.map((m) => ({
    uid: m.uid,
    name: m.name,
    hasAvatar: m.hasAvatar,
    frameId: m.frameId,
    wasName: null,
    status: "" as const,
    before: side === "before" ? stat(m) : null,
    after: side === "after" ? stat(m) : null,
    role: null,
    rank: {
      before: side === "before" ? (ranks.get(m.uid) ?? null) : null,
      after: side === "after" ? (ranks.get(m.uid) ?? null) : null,
    },
  }));
}

/**
 * Every member of either roster, matched by uid (§3.8): joined, left, or stayed (maybe renamed).
 * With only one roster (the After has not run) nothing is diffed: it is the current roster.
 */
export function memberViews(before: MemberRow[], after: MemberRow[]): MemberView[] {
  if (!canCompare(before, after)) {
    return after.length > 0 ? singleRoster(after, "after") : singleRoster(before, "before");
  }
  const diff = rosterDiff(before, after);
  const [rankBefore, rankAfter] = [mightRanks(before), mightRanks(after)];
  const rank = (uid: number) => ({
    before: rankBefore.get(uid) ?? null,
    after: rankAfter.get(uid) ?? null,
  });
  return [
    ...diff.stayed.map(({ before: b, after: a }) => ({
      uid: a.uid,
      name: a.name,
      hasAvatar: a.hasAvatar,
      frameId: a.frameId,
      wasName: b.name !== a.name ? b.name : null,
      status: "" as const,
      before: stat(b),
      after: stat(a),
      rank: rank(a.uid),
      role: null,
    })),
    ...diff.joined.map((a) => ({
      uid: a.uid,
      name: a.name,
      hasAvatar: a.hasAvatar,
      frameId: a.frameId,
      wasName: null,
      status: "joined" as const,
      before: null,
      after: stat(a),
      rank: rank(a.uid),
      role: null,
    })),
    ...diff.left.map((b) => ({
      uid: b.uid,
      name: b.name,
      hasAvatar: b.hasAvatar,
      frameId: b.frameId,
      wasName: null,
      status: "left" as const,
      before: stat(b),
      after: null,
      rank: rank(b.uid),
      role: null,
    })),
  ];
}

type Roles = ReadonlyMap<number, Role>;

/**
 * Marks each member with the role of the roster they are shown from: the After's, or the Before's for
 * someone who left (or when only the Before exists). A member demoted between the two is unmarked.
 */
export function withRoles(views: MemberView[], before: Roles, after: Roles): MemberView[] {
  return views.map((m) => ({ ...m, role: (m.after ? after : before).get(m.uid) ?? null }));
}

/** An event's two rosters as the member list shows them: merged by uid, with each member's role. */
export const viewsOf = (d: {
  membersBefore: MemberRow[];
  membersAfter: MemberRow[];
  rolesBefore: Roles;
  rolesAfter: Roles;
  gaps?: ReadonlyMap<number, MemberGap | null>;
}) => {
  const { gaps } = d;
  const views = withRoles(
    memberViews(d.membersBefore, d.membersAfter),
    d.rolesBefore,
    d.rolesAfter,
  );
  if (!gaps) return views;
  return views.map((m) => (m.before && m.after ? { ...m, gap: gaps.get(m.uid) ?? null } : m));
};

/** The views with D173's kills gained from the alliance's own list (`ownMembers`); undefined keeps them as they
 * are. Someone in no list of the result has an unknown gain, after everyone it lists. */
export function withKillsGains(views: MemberView[], own: OwnList | undefined): MemberView[] {
  if (!own) return views;
  const at = new Map(own.members.map((m, order) => [m.uid, { m, order }]));
  return views.map((v) => {
    const found = at.get(v.uid);
    const killsGained = found
      ? { gain: found.m.gain, order: found.order, status: found.m.status }
      : { gain: null, order: own.members.length, status: null };
    return { ...v, killsGained };
  });
}

/** The R5 leader first, then the titled officers by might, highest first. */
export function leadership(views: MemberView[]): MemberView[] {
  const leaders = views.filter((m) => m.role?.kind === "leader");
  const officers = views.filter((m) => m.role?.kind === "officer");
  return [...leaders, ...officers.sort((a, b) => mightOf(b) - mightOf(a))];
}

export const SORT_KEYS = ["might", "mightDelta", "kills", "killsDelta", "lv", "name"] as const;
export type SortKey = (typeof SORT_KEYS)[number];
/** The sorts by a change between the two rosters: offered only when both exist. */
export const CHANGE_SORTS: readonly SortKey[] = ["mightDelta", "killsDelta"];

/** Joined or Left only (`show=` in the URL, as member history); "" keeps everyone. */
export type MemberShow = "" | "joined" | "left";

export interface MemberFilter {
  sort: SortKey;
  desc: boolean;
  name: string;
  show: MemberShow;
  /** Indexes into `mightSteps(members)`: the range's low and high ends. */
  lo: number;
  hi: number;
}

/** Everyone, by might, highest first, over the roster's whole might range. */
export const plainFilter = (steps: number[]): MemberFilter => ({
  sort: "might",
  desc: true,
  name: "",
  show: "",
  lo: 0,
  hi: steps.length - 1,
});

/** A member's might now: the after roster's, or the before roster's for one who left. */
export const mightOf = (m: MemberView) => (m.after ?? m.before)?.power ?? 0;

/** The roster's distinct might values, low to high: the stops of the might range. */
export function mightSteps(members: MemberView[]): number[] {
  return [...new Set(members.map(mightOf))].sort((a, b) => a - b);
}

/** The might range kept by its values when the roster's figures change (a page that updates itself, issue
 * 931): an end that was open stays open, another goes to the nearest step inside the range. */
export function keepRange<F extends Pick<MemberFilter, "lo" | "hi">>(
  f: F,
  was: readonly number[],
  now: readonly number[],
): F {
  const [low, high] = [was[f.lo] ?? -Infinity, was[f.hi] ?? Infinity];
  const last = now.length - 1;
  const lo = now.findIndex((v) => v >= low);
  const hi = now.findLastIndex((v) => v <= high);
  const top = f.hi >= was.length - 1 ? last : Math.max(0, hi);
  const bottom = f.lo === 0 ? 0 : lo < 0 ? last : lo;
  // No value is inside the range any more: both ends go to the step just under it.
  return { ...f, lo: Math.min(bottom, top), hi: top };
}

const gap = (a: number | null | undefined, b: number | null | undefined) =>
  a == null || b == null ? null : b - a;

/** Changes exist only for members present in both rosters, and only when both snapshots are fresh. With
 * several windows a Might or Kills change is the sum of the windows' (D160); kills as `knownKills`, so one
 * unknown at a window's Before or After leaves out that window only (D15). Level stays Start to End. */
export function change(
  m: MemberView,
  field: "power" | "kills" | "lv",
  canDelta: boolean,
): number | null {
  if (!canDelta) return null;
  if (field === "kills" && m.killsGained) return m.killsGained.gain;
  const d = gap(m.before?.[field], m.after?.[field]);
  if (field === "lv" || m.gap === undefined) return d;
  return windowsChange(m, field, d);
}

/** A member's Might or Kills change over several windows; `d`: End less Start. */
function windowsChange(m: MemberView, field: "power" | "kills", d: number | null): number | null {
  if (!m.before || !m.after || !m.gap) return null;
  return field === "power"
    ? gap(m.gap.power, d)
    : knownKills([m.before.kills, ...m.gap.kills, m.after.kills]);
}

/** The kills gain War turnout counts, so its gainers are the first rows: the change itself with several
 * windows (D160), else `killsGain`, a null as 0 (D15). */
function killsOrder(m: MemberView, canDelta: boolean) {
  // D173: the order lib/kills.ts sets, first in it first.
  if (m.killsGained) return canDelta ? -m.killsGained.order : null;
  if (m.gap !== undefined) return change(m, "kills", canDelta);
  return canDelta && m.before && m.after ? killsGain(m.before.kills, m.after.kills) : null;
}

/** For a member in both rosters, the side whose kills are unknown (D15): the side the ± Kills order counts
 * as 0. The row says so after its `—` (D15 amendment, #692). */
export function killsUnknownAt(m: MemberView, canDelta: boolean): "start" | "end" | null {
  if (!canDelta || !m.before || !m.after) return null;
  return m.before.kills === null ? "start" : m.after.kills === null ? "end" : null;
}

function sortValue(m: MemberView, key: SortKey, canDelta: boolean): number | string {
  const now = m.after ?? m.before;
  const values: Record<SortKey, number | string | null | undefined> = {
    might: now?.power,
    mightDelta: change(m, "power", canDelta),
    kills: now?.kills,
    killsDelta: killsOrder(m, canDelta),
    lv: now?.lv,
    name: m.name.toLowerCase(),
  };
  return values[key] ?? (key === "name" ? "" : Number.NEGATIVE_INFINITY);
}

/** The members the filter keeps, in its order. */
export function filterMembers(
  members: MemberView[],
  f: MemberFilter,
  steps: number[],
  canDelta: boolean,
): MemberView[] {
  const [lo, hi] = [steps[f.lo] ?? -Infinity, steps[f.hi] ?? Infinity];
  const text = f.name.trim().toLowerCase();
  const sign = f.desc ? -1 : 1;
  return members
    .filter(
      (m) =>
        mightOf(m) >= lo &&
        mightOf(m) <= hi &&
        m.name.toLowerCase().includes(text) &&
        (f.show === "" || m.status === f.show),
    )
    .sort((a, b) => {
      const x = sortValue(a, f.sort, canDelta);
      const y = sortValue(b, f.sort, canDelta);
      return x < y ? -sign : x > y ? sign : 0;
    });
}

/**
 * The list's start from the page's URL: `show=joined|left` only when the two rosters can be compared with
 * both sides usable (no change against a stale side, REVIEW item 1) and someone is in that set (an empty
 * list would have no chip to clear it), `sort=` only a sort the list offers. Anything else is ignored: the
 * list opens as it always does.
 */
export function filterFromUrl(
  params: { show?: string | string[] | null | undefined; sort?: string | string[] | undefined },
  mode: { canDelta: boolean; compared: boolean },
  members: readonly Pick<MemberView, "status">[],
): Pick<MemberFilter, "show" | "sort" | "desc"> {
  const asked = params.show === "joined" || params.show === "left";
  const show =
    asked && mode.canDelta && mode.compared && members.some((m) => m.status === params.show);
  const sort = SORT_KEYS.find((k) => k === params.sort);
  const offered = sort !== undefined && (mode.compared || !CHANGE_SORTS.includes(sort));
  const key = offered ? sort : "might";
  return { show: show ? (params.show as MemberShow) : "", sort: key, desc: key !== "name" };
}

/** What the address asks of the list, and what the list can show of it (`filterFromUrl`). */
export interface UrlFilter {
  asked: { show: string; sort: string };
  next: ReturnType<typeof filterFromUrl>;
}

/**
 * What the list does when the address or its figures change: null for nothing new; `start` over for a link to
 * another filter; `follow` when the same address can now be shown (its sort's figures came), or no longer can
 * (nobody joined any more); `none` when the list already shows it.
 */
export function urlStep(
  seen: UrlFilter,
  now: UrlFilter,
  f: Pick<MemberFilter, "show" | "sort">,
):
  | { kind: "start" | "none" }
  | { kind: "follow"; filter: Partial<ReturnType<typeof filterFromUrl>> }
  | null {
  const { asked, next } = now;
  if (seen.asked.show !== asked.show || seen.asked.sort !== asked.sort)
    return { kind: next.show !== f.show || next.sort !== f.sort ? "start" : "none" };
  const [show, sort] = [seen.next.show !== next.show, seen.next.sort !== next.sort];
  if (!show && !sort) return null;
  return {
    kind: "follow",
    filter: { ...(show && { show: next.show }), ...(sort && { sort: next.sort, desc: next.desc }) },
  };
}

/** The id of the alliance page's member list heading, where every drilldown lands. */
export const MEMBERS_ID = "members";

/** The event page's charts whose rows open the member list sorted, so it says why on arrival (D158). */
export const ARRIVALS = ["war_turnout", "kill_share"] as const;
export type Arrival = (typeof ARRIVALS)[number];

/** The chart that opened the list (`from=`, a system boundary), or null. */
export const arrivalOf = (raw: unknown): Arrival | null => ARRIVALS.find((a) => a === raw) ?? null;

/**
 * An alliance page's member list with Joined or Left on, or sorted by one figure: a drilldown's target.
 * `from` names the chart that opened it, for the arrival line.
 */
export const drillHref = (
  page: string,
  q: { show: "joined" | "left" } | { sort: SortKey },
  from?: Arrival,
) => `${page}?${new URLSearchParams({ ...q, ...(from && { from }) }).toString()}#${MEMBERS_ID}`;
