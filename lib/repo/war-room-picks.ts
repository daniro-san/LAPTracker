// The war room's city split (issue 1029, D187 decision 6, PR 3): the cities each accepted alliance plans to
// take. Only an alliance that has accepted the room picks, and only for itself; nobody changes another's
// pick. A pick saved or deleted is a change of the room (D187's "last change", for the 30-day purge). A pick
// goes with its alliance's row (the foreign key), so leaving, a removal and a deleted workspace take it out.
// Each write locks the room's row first, as the membership's writes do (war-rooms.ts).
import { and, asc, eq } from "drizzle-orm";

import type { Db } from "../db";
import { warRoomCityPicks } from "../schema-war-room";
import { changed, lock, stateOf } from "./war-rooms";

export interface CityPick {
  unionId: number;
  x: number;
  y: number;
}

/** Every pick in the room, by city. */
export function picksIn(db: Db, roomId: number): Promise<CityPick[]> {
  return db
    .select({ unionId: warRoomCityPicks.unionId, x: warRoomCityPicks.x, y: warRoomCityPicks.y })
    .from(warRoomCityPicks)
    .where(eq(warRoomCityPicks.roomId, roomId))
    .orderBy(asc(warRoomCityPicks.x), asc(warRoomCityPicks.y), asc(warRoomCityPicks.unionId));
}

/**
 * `unionId`, accepted in the room, plans to take the city at (x, y) (`on`) or no longer does. A change only
 * when a pick was saved or deleted; a repeat changes nothing. The caller checks that (x, y) is a city.
 */
export function setPick(
  db: Db,
  roomId: number,
  unionId: number,
  city: { x: number; y: number },
  on: boolean,
  now: Date,
): Promise<"ok" | "not_found"> {
  return db.transaction(async (tx) => {
    if (!(await lock(tx, roomId)) || (await stateOf(tx, roomId, unionId)) !== "accepted")
      return "not_found";
    const row = { roomId, unionId, x: city.x, y: city.y };
    const done = on
      ? await tx.insert(warRoomCityPicks).values(row).onConflictDoNothing().returning()
      : await tx
          .delete(warRoomCityPicks)
          .where(
            and(
              eq(warRoomCityPicks.roomId, roomId),
              eq(warRoomCityPicks.unionId, unionId),
              eq(warRoomCityPicks.x, city.x),
              eq(warRoomCityPicks.y, city.y),
            ),
          )
          .returning();
    if (done.length > 0) await changed(tx, roomId, now);
    return "ok";
  });
}
