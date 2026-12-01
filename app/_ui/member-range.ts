// Kills by time on the alliance page (2026-11-28): the range its member list takes while it sorts by kills
// (MembersExplorer), with the picker and, for a range other than Start to End, that range's figures from the
// same read as the event page's list (app/_ui/KillsByTime.tsx). On D173's figures (issue 929) they are
// lib/kills.ts's own list of the alliance (`rangeFromGains`).
import type { Dictionary } from "@/lib/copy";
import { bothListsNote } from "@/lib/kills-shown";
import {
  pickRange,
  type EventProgress,
  type KillsRange,
  type PickedRange,
  type RangedMember,
  type RangeRead,
} from "@/lib/queries";

import { loadSoFar } from "./event-page";
import type { Clock } from "./format";
import { lateStartNotes } from "./kills-context";
import { choiceOf, kvkOf, missingNotes } from "./kills-range-choice";
import { rangeHref, windowsNote, type Search } from "./KillsByTime";
import { MEMBERS_ID } from "./member-views";
import { sharedKillsRange, sharedRangeReads } from "./public-reads";
import type { RangeChoice } from "./RangeForm";
import { notInNewest } from "./SoFar";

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

/** What the alliance page's member list needs for a range: the picker, and, for a range other than Start
 * to End, each member's kills gained and kills at the later reading (null: no figures for this range). */
export interface MemberRange {
  choice: RangeChoice;
  /** The member list's address and anchor, where the picker submits. */
  action: string;
  isDefault: boolean;
  data: {
    rows: Pick<
      RangedMember,
      "uid" | "name" | "kills" | "total" | "place" | "places" | "switched" | "might"
    >[];
    unpaired: { uid: number; name: string }[];
    total: KillsRange["total"];
    /** The event has several windows; absent with one. */
    several?: true;
    /** D173 (`D173_FIGURES_ON`): rows in lib/kills.ts's order, the members in the total, and who the places are
     * among; absent while it is off. */
    gains?: { counted: number; note: string | null };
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
    // On D173's figures: no range across windows (the windows note says why), else the alliance's data at
    // the later reading isn't newer.
    choice.notes = data.gains ? windowsNote(range.from, copy) : [{ text: copy.killsRange.gap }];
    return { choice, action, isDefault, data: null };
  }
  choice.notes = [
    ...(await lateStartNotes(eventId, range.from, clock, copy)),
    ...notInNote(progress, range, clock, copy),
    ...windowsNote(range.from, copy),
  ];
  return { choice, action, isDefault, data: rangeData(data, range.from, copy) };
}

/** The alliance list's figures from the range's read. */
function rangeData(data: KillsRange, from: RangeRead, copy: Dictionary): MemberRange["data"] {
  return {
    rows: data.ranked.map(({ uid, name, kills, total, place, places, switched, might }) => ({
      uid,
      name,
      kills,
      total,
      place,
      ...(places !== undefined && { places }),
      ...(switched && { switched }),
      ...(might !== undefined && { might }),
    })),
    unpaired: data.unpaired.map(({ uid, name }) => ({ uid, name })),
    total: data.total,
    ...(from.several && { several: true }),
    ...(data.gains && {
      gains: { counted: data.gains.counted, note: bothListsNote(data.gains.covers, copy) },
    }),
  };
}
