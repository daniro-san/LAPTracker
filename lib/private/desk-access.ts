// Alliance settings' "Who can open the desk" (issue 621's list, D181), for every desk session of the
// workspace, read-only seats included: names and seats only, never a position or a personal figure. Only the
// R5 removes a running allowlist entry from it, with an Undo (issue 621, D181 amendment 2026-12-05).
import type { Db } from "../db";
import { roleOf } from "../queries/leadership";
import { removeDeskEntry, undoDeskEntryRemoval } from "../repo/allowlist-end";
import { deskPeople, type DeskPerson } from "../repo/desk-people";
import { ownLink, type LinkState } from "../repo/player-links";
import type { TrashBy } from "../repo/trash";
import { latestRoster, type RosterEntry } from "../repo/workspace-rosters";
import type { WorkspaceAccess } from "./access";

export type { DeskPerson };

export const whoCanOpen = (db: Db, access: WorkspaceAccess, now: Date): Promise<DeskPerson[]> =>
  deskPeople(db, access.workspaceId, now);

/** The player a roster ranks R5 (`rank_code` 105). */
const ranksR5 = (m: Pick<RosterEntry, "rankCode" | "rankLabel">) =>
  m.rankCode !== null && roleOf(m.rankCode, m.rankLabel)?.kind === "leader";

/**
 * A person's own "This is me" (D142): an officer's is approved at once, except a link to the player the
 * newest roster ranks R5, which waits for another officer's Approve (issue 621); a member's always waits.
 */
export const ownLinkState = (
  officer: boolean,
  player: Pick<RosterEntry, "rankCode" | "rankLabel">,
): LinkState => (officer && !ranksR5(player) ? "approved" : "pending");

/**
 * The R5's own desk (issue 621): an officer's session, not a read-only seat, whose approved "This is me"
 * (D142) is the player the alliance's newest daily roster ranks R5. A link approved while the player was not
 * the R5 stays approved if they become it.
 */
export async function isR5(db: Db, access: WorkspaceAccess): Promise<boolean> {
  if (access.readOnly) return false;
  const me = await ownLink(db, access.workspaceId, access.user.id);
  if (me?.state !== "approved") return false;
  const roster = await latestRoster(db, access.unionId);
  return roster.some((m) => m.uid === me.uid && ranksR5(m));
}

/**
 * The R5's Remove of a person's running entry, or its Undo (`undo`), under the question's request id (D100):
 * true when done or a replay finds its own. The caller has checked `isR5`.
 */
export const changeDeskEntry = (
  db: Db,
  access: WorkspaceAccess,
  input: { user: number; requestId: string; undo?: true | undefined },
  now: Date,
): Promise<boolean> => {
  const by: TrashBy = { userId: access.user.id, requestId: input.requestId, now };
  return (input.undo ? undoDeskEntryRemoval : removeDeskEntry)(
    db,
    access.workspaceId,
    input.user,
    by,
  );
};
