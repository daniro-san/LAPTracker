// The member card's History tab, per member (issue 516, D136 amendment of 2026-12-04): the weekly thanks that
// named them and their roll call marks, both over the last 8 game weeks. Thanks come first (D75). A roll
// call with no mark for them says nothing ("not set" never counts, D75). Raid prep is left out: outside the
// raid window the card shows nothing about shields (D136 amendment of 2026-11-22, D137).
import type { Db } from "../db";
import { ownMarks } from "../repo/me";
import { sharesNaming } from "../repo/thanks";
import { fill } from "../words";
import type { WorkspaceAccess } from "./access";
import { addDays, dayIn, mondayOf } from "./calendar-time";
import type { WorkspaceDictionary } from "./dictionary";
import { featureOn } from "./features";
import type { Mark, RollKind } from "./roll-call-rules";
import { callTitle, markWord } from "./roll-call-words";

/** How many game weeks History looks back over, this one included. */
export const HISTORY_WEEKS = 8;

/** One part of History: its heading and its lines, the newest first. */
export interface HistoryPart {
  head: string;
  lines: string[];
}

export interface CardHistory {
  /** "Thanks shared": "Week of Mon, Nov 16 · Discord, members’ board"; null when no share named them. */
  thanks: HistoryPart | null;
  /** "Roll calls, last 8 weeks": "Sat, Nov 21 · Undead Siege: Took part"; null with no mark or the tab off. */
  rollCalls: HistoryPart | null;
}

const part = (head: string, lines: string[]): HistoryPart | null =>
  lines.length === 0 ? null : { head, lines };

/** The shares as one line per week, the places in a fixed order (Discord, then the members' board). */
export function thanksLines(
  shares: readonly { week: string; target: string }[],
  t: WorkspaceDictionary,
  date: (day: string) => string,
): string[] {
  const weeks = new Map<string, Set<string>>();
  for (const s of shares) weeks.set(s.week, (weeks.get(s.week) ?? new Set()).add(s.target));
  return [...weeks]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([week, to]) =>
      fill(t["card.history.thanked"], {
        date: date(week),
        where: (["discord", "board"] as const)
          .filter((p) => to.has(p))
          .map((p) => t[`card.history.${p}`])
          .join(", "),
      }),
    );
}

/** The marks as lines, the newest day first; Raid prep's and cleared ones are left out. */
export function rollCallLines(
  marks: readonly {
    kind: string;
    variant: string | null;
    day: string;
    part: string;
    mark: string | null;
  }[],
  t: WorkspaceDictionary,
  date: (day: string) => string,
): string[] {
  return marks
    .filter((m) => m.part === "main" && m.kind !== "shield" && m.mark !== null)
    .sort((a, b) => b.day.localeCompare(a.day))
    .map((m) => {
      const kind = m.kind as RollKind;
      return fill(t["card.history.mark"], {
        date: date(m.day),
        title: callTitle({ kind, variant: m.variant, placed: null }, t),
        mark: markWord(m.mark as Mark, kind, t),
      });
    });
}

/** The member's History parts, read for the workspace's own alliance and its own records only. */
export async function cardHistory(
  db: Db,
  access: WorkspaceAccess,
  member: { uid: number; name: string },
  at: { now: Date; zone: string; t: WorkspaceDictionary },
  date: (day: string) => string,
): Promise<CardHistory> {
  const today = dayIn(at.zone, at.now.getTime());
  const from = addDays(mondayOf(today), -7 * (HISTORY_WEEKS - 1));
  const rolls = featureOn(access, "roll_call");
  const [shares, marks] = await Promise.all([
    sharesNaming(db, access.workspaceId, member.name, from),
    rolls ? ownMarks(db, access.workspaceId, member.uid, { from, to: today, archived: true }) : [],
  ]);
  return {
    thanks: part(at.t["card.history.thanks"], thanksLines(shares, at.t, date)),
    rollCalls: part(at.t["card.history.rollCalls"], rollCallLines(marks, at.t, date)),
  };
}
