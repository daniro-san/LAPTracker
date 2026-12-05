// The war room's words (issue 1029, D187) out of the officer's dictionary, and the refusal lines the client
// writes show.
import type { WorkspaceDictionary } from "@/lib/private/dictionary";
import {
  allianceText,
  alliancesText,
  WAR_ROOM_CAP,
  type RoomAlliance,
  type RoomCard,
} from "@/lib/private/war-room";
import { fill } from "@/lib/words";

import type { WarRoomErrors } from "./WarRoomActions";

export const errorsOf = (t: WorkspaceDictionary): WarRoomErrors => ({
  failed: t["warRoom.failed"],
  full: fill(t["warRoom.invite.full"], { cap: WAR_ROOM_CAP }),
  taken: t["warRoom.taken"],
  two: t["warRoom.vote.two"],
  gone: t["warRoom.gone"],
});

/** A row of a list on the war room's pages. */
export const ROW = "border-t border-rule py-2 first:border-t-0";

/** The links of the war room's pages. */
export const LINK =
  "inline-flex min-h-11 items-center font-semibold text-plum underline underline-offset-4";

/** A room's name: the other alliances in it, or "only your alliance so far". */
export function roomName(room: RoomCard, t: WorkspaceDictionary, language: string): string {
  const others = room.accepted.filter((a) => !a.own);
  return others.length === 0
    ? t["warRoom.room.alone"]
    : fill(t["warRoom.room.with"], { tags: alliancesText(others, language) });
}

/** A tracked alliance in the picker: its tag and name. */
export const choiceText = (a: RoomAlliance) => ({
  unionId: a.unionId,
  label: a.tag && a.name ? `[${a.tag}] ${a.name}` : allianceText(a),
});
