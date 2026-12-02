// The Movers section's lists (#70) from the movers read model: one tab per metric and direction, plus
// the Rank tab; one list per scope (alliances, members). Server side; app/_ui/Movers.tsx draws them.
import { rankDelta } from "@/lib/compute";
import type { Dictionary } from "@/lib/copy";
import type { OwnList, Place } from "@/lib/kills";
import { bothListsNote, placeText } from "@/lib/kills-shown";
import type {
  AllianceMover,
  AllianceMoverLists,
  KillsEmptyWhy,
  MemberMover,
  MoverLists,
  RosterChange,
} from "@/lib/queries";

import { fellWithLeavers, leaversOf } from "./event-rows";
import { allianceLabel } from "./format";

export interface MoverItem {
  key: string;
  href: string;
  /**
   * Alliances: the ledger rank by might after the event and its move (D23), as on the comparison
   * table; on D173's Kills list, the kills place instead, a range such as `1–2`, without a move. Members: the
   * place in the list, without a move.
   */
  rank: { n: number | string | null; move?: number | null };
  label: string;
  /** A member's alliance tag after the event. */
  tag?: string | null;
  /** Alliances only: the emblem beside the name. */
  badgeId?: number | null;
  delta: number | null;
  base: number | null;
  /** The `*` member mark: the alliance's total fell while members left (D33). */
  mark: boolean;
  /** So far only: the time of a figure older than the newest reading. */
  at?: string | null;
  /** D173's member Kills list: the two readings list them in different alliances. */
  switched?: boolean;
  /** D173's member Kills list (issue 920): their might change over the same readings; null when unknown. */
  might?: number | null;
}

export type MoverKey = keyof AllianceMoverLists;

export interface MoverScope {
  key: string;
  /** The list's heading; null when the page has one scope only (the alliance page). */
  title: string | null;
  /** The Rank lists exist for alliances only. */
  lists: Partial<Record<MoverKey, MoverItem[]>>;
  /** A line under one list: who D173's places are among. */
  notes?: Partial<Record<MoverKey, string>>;
  /** D173's member Kills list: why it is empty, said in place of `—` (issue 1161). */
  killsWhy?: KillsEmptyWhy;
}

/** The Movers section's anchor: the event page's "Grandma noticed ↓" jump link points here. */
export const MOVERS_ID = "movers";
/** The anchors of War turnout's and Kill share vs might share's headings. */
export const WHO_FOUGHT_ID = "who-fought-h";
export const WHO_CARRIED_ID = "who-carried-h";

/** The tabs, in order: the head's word, its arrow (null: both), and the lists it shows. */
export const MOVER_TABS = [
  { key: "mightGains", word: "might", up: true, lists: ["mightGains"] },
  { key: "mightLosses", word: "might", up: false, lists: ["mightLosses"] },
  { key: "killsGains", word: "kills", up: true, lists: ["killsGains"] },
  { key: "rank", word: "rank", up: null, lists: ["rankUp", "rankDown"] },
] as const;

export type MoverTab = (typeof MOVER_TABS)[number]["key"];

const listKeys = ["mightGains", "mightLosses", "killsGains"] as const;

/** A list's row, with D173's kills place when it has one (`KillsTop`). */
type ListRow<R> = MoverLists<R>["mightGains"][number] & {
  place?: Place;
  switched?: boolean;
  might?: number | null;
};

function lists<R>(lists: MoverLists<R> | null, item: (m: ListRow<R>) => MoverItem) {
  return Object.fromEntries(listKeys.map((k) => [k, (lists?.[k] ?? []).map(item)]));
}

/** While the event has no End: the time of a figure older than the newest reading, else null. */
type OlderTime = (at: Date) => string | null;

const olderOf = (older: OlderTime | undefined, at: Date | null | undefined) =>
  older && at ? { at: older(at) } : {};

/** `older` is given while there is no End; the lists by rank, which the End ranks, are then left out. */
export function allianceScope(
  movers: MoverLists<AllianceMover> | AllianceMoverLists | null,
  eventId: number,
  changes: Map<number, RosterChange>,
  copy: Dictionary,
  older?: OlderTime,
): MoverScope {
  /** One alliance row: its ledger rank and move, or its kills place, then its might change unless a delta is
   * given. */
  const item = (
    row: AllianceMover,
    delta?: number,
    base?: number | null,
    place?: Place,
  ): MoverItem => {
    const might =
      row.before?.totalPower != null && row.after?.totalPower != null
        ? row.after.totalPower - row.before.totalPower
        : null;
    const d = delta ?? might;
    return {
      key: String(row.unionId),
      href: `/events/${eventId}/alliances/${row.unionId}`,
      rank: place
        ? { n: placeText(place) }
        : {
            n: older ? row.ledger.before : row.ledger.after,
            move: rankDelta(row.ledger.before, row.ledger.after),
          },
      label: allianceLabel(row.tag, row.name),
      badgeId: row.badgeId,
      delta: d,
      base: base === undefined ? (row.before?.totalPower ?? null) : base,
      mark: fellWithLeavers(d, leaversOf(changes.get(row.unionId))),
      ...olderOf(older, row.at),
    };
  };
  const ranked = movers && "rankUp" in movers ? movers : { rankUp: [], rankDown: [] };
  return {
    key: "alliances",
    title: copy.ledger.alliances,
    lists: {
      ...lists(movers, (m) => item(m.row, m.delta, m.base, m.place)),
      ...(!older && {
        rankUp: ranked.rankUp.map((m) => item(m.row)),
        rankDown: ranked.rankDown.map((m) => item(m.row)),
      }),
    },
  };
}

/** `notes`: a line under a list (`MoverScope.notes`). D173's Kills rows show their place, a range such as `1–2`,
 * and whether the member changed alliance. `tagged`: false on one alliance's own page, where a member's tag
 * repeats the title (issue 901). */
export function memberScope(
  movers: MoverLists<MemberMover> | null,
  title: string | null,
  older?: OlderTime,
  notes?: MoverScope["notes"],
  tagged = true,
): MoverScope {
  return {
    key: "members",
    title,
    ...(notes && { notes }),
    ...(movers?.killsWhy && { killsWhy: movers.killsWhy }),
    lists: lists(movers, (m) => ({
      key: String(m.row.uid),
      href: `/players/${m.row.uid}`,
      rank: { n: m.place ? placeText(m.place) : m.rank },
      ...(m.switched && { switched: true }),
      ...(m.might !== undefined && { might: m.might }),
      label: m.row.name,
      tag: tagged ? m.row.tag : null,
      delta: m.delta,
      base: m.base,
      mark: false,
      ...olderOf(older, m.row.at),
    })),
  };
}

/** The alliance page's Members tabs: D173's `both_lists` line under the Kills list when its places are only
 * among the members in the alliance at both readings (`OwnList.covers`). Every member is in the alliance after
 * the event, so no row shows its tag (issue 901). */
export const ownMemberScope = (
  movers: MoverLists<MemberMover> | null,
  covers: OwnList["covers"] | undefined,
  copy: Dictionary,
) => {
  const note = bothListsNote(covers, copy);
  return memberScope(
    movers,
    null,
    undefined,
    note === null ? undefined : { killsGains: note },
    false,
  );
};

/** The tab Biggest changes opens on: `lead` when it has a row (a KvK's Kills ▲, issue 900), else the first
 * with a row, so it does not open on empty lists. */
export const firstTab = (scopes: readonly MoverScope[], lead?: MoverTab): MoverTab => {
  const filled = MOVER_TABS.filter((t) =>
    scopes.some((s) => t.lists.some((k) => s.lists[k]?.length)),
  );
  return (filled.find((t) => t.key === lead) ?? filled[0])?.key ?? "mightGains";
};
