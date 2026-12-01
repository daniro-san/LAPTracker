// Event vs event on D173's kills gained (issue 929, while `D173_FIGURES_ON` is on): each event's kills change
// is lib/kills.ts's gain from its Start to its End, for an alliance, a member and the player view, with no
// percent (the gain counts members, not the stored total), a member who changed alliance marked, and an
// event's kills total hidden when its alliances' data times don't allow adding them (D173 point 3). An event
// with several windows has no such range, so its kills are unknown (D173 point 6).
import type { Db } from "../db";
import { serverGain, type KillsResult } from "../kills";
import { D173_FIGURES_ON } from "../kills-switch";
import { eventKills } from "./kills";

/** One event's D173 result from its Start to its End; null when there is no such range, or while the gains
 * are paused (D173 point 8). Undefined while the switch is off. `end` names a sample only while the End is running or has no usable row, and then no alliance,
 * member or player of the event has a change for its gain to replace. */
export async function compareGains(
  db: Db,
  eventId: number,
  paused: boolean,
): Promise<KillsResult | null | undefined> {
  if (!D173_FIGURES_ON) return undefined;
  return paused ? null : eventKills(db, eventId, "start", "end");
}

/** A member's or player's known gain in that event, and whether the two readings list them in different
 * alliances; unknown when the result doesn't list them. */
export function personGain(result: KillsResult | null, uid: number) {
  const m = result?.members.find((x) => x.uid === uid);
  return { gain: m?.gain ?? null, switched: m?.status === "switched" && m.gain !== null };
}

/** Figures whose kills change is `gain`, with no kills percent; `switched` marks a person's own gain. */
export function withGain<
  F extends { change: { power: number; kills: number | null } | null; opening: unknown },
>(f: F, gain: number | null, switched = false): F {
  const opening = f.opening && { ...(f.opening as object), kills: null };
  return {
    ...f,
    change: f.change && { ...f.change, kills: gain },
    opening,
    // Marked only beside a shown gain: a row with no change shows none.
    ...(switched && f.change && { switched: true }),
  };
}

/** The alliance's figures on that event's result. */
export const allianceGain = <F extends Parameters<typeof withGain>[0]>(
  f: F | null,
  result: KillsResult | null,
  unionId: number,
): F | null => f && withGain(f, result?.alliances.find((a) => a.unionId === unionId)?.gain ?? null);

/** Whether the result's alliances' times allow adding their gains (`serverGain`'s rule); false with none. */
export const addable = (result: KillsResult | null) =>
  result !== null && serverGain(result.why, [0]).gain !== null;
