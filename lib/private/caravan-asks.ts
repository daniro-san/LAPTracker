// Members ask for a caravan role, officers see who asked (issue 1130, D179). The member's side takes a
// MeAccess (an approved link, D142): the uid is the link's, never the request's. One standing ask per member
// per workspace, until they withdraw it or an officer seats them (lib/private/calendar.ts deletes it with the
// seat). Asking is never a promise (D75): nothing here seats anyone or changes the suggestions' ranking.
// The officers' list takes a WorkspaceAccess and shows only members of the alliance's newest roster. Nothing
// here is logged.
import { z } from "zod";

import { dayIn } from "../calendar-time";
import type { Db } from "../db";
import { addAsk, askOf, asksOf, removeAsks } from "../repo/caravan-asks";
import { anyRoster } from "../repo/workspace-any-roster";
import { CARAVAN_ASK_ROLES, type CaravanAskRole } from "../schema";
import type { MeAccess, WorkspaceAccess } from "./access";
import { pickableMembers } from "./calendar";
import type { Ask } from "./caravan-suggest";

/** A member's write from their own page: strict, so it names no uid; the uid is the link's. */
export const caravanAskInput = z.discriminatedUnion("action", [
  z.object({ action: z.literal("ask"), role: z.enum(CARAVAN_ASK_ROLES) }).strict(),
  z.object({ action: z.literal("withdraw") }).strict(),
]);
export type CaravanAskInput = z.infer<typeof caravanAskInput>;

/** The member's own open ask: the role and the server day they asked. */
export interface OwnCaravanAsk {
  role: CaravanAskRole;
  day: string;
}

/** The member's own ask, for their page; null when they have none. */
export async function ownCaravanAsk(
  db: Db,
  me: MeAccess,
  zone: string,
): Promise<OwnCaravanAsk | null> {
  const row = await askOf(db, me.workspaceId, me.uid);
  return row && { role: row.role, day: dayIn(zone, row.askedAt.getTime()) };
}

export type CaravanAskResult = "left" | { ask: OwnCaravanAsk | null };

/** The member's Ask or Withdraw, for their own link's uid. A member who left the alliance asks nothing. */
export async function sendCaravanAsk(
  db: Db,
  me: MeAccess,
  input: CaravanAskInput,
  now: Date,
  zone: string,
): Promise<CaravanAskResult> {
  const key = { workspaceId: me.workspaceId, uid: me.uid };
  if (input.action === "withdraw") {
    await removeAsks(db, me.workspaceId, [me.uid]);
    return { ask: null };
  }
  const roster = await anyRoster(db, me.unionId);
  if (!roster?.members.some((m) => m.uid === me.uid)) return "left";
  await addAsk(db, key, input.role, now);
  return { ask: await ownCaravanAsk(db, me, zone) };
}

/** The workspace's asks for the Caravans page, oldest first: only members of the newest roster, by name. */
export async function caravanAskList(
  db: Db,
  access: WorkspaceAccess,
  zone: string,
): Promise<Ask[]> {
  const [rows, members] = await Promise.all([
    asksOf(db, access.workspaceId),
    pickableMembers(db, access),
  ]);
  const names = new Map(members.map((m) => [m.uid, m.name]));
  return rows.flatMap((r) => {
    const name = names.get(r.uid);
    return name === undefined
      ? []
      : [{ uid: r.uid, name, role: r.role, day: dayIn(zone, r.askedAt.getTime()) }];
  });
}
