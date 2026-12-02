// Alliance settings' "Who can open the desk" (issue 621's list, D180), for every desk session of the
// workspace, read-only seats included: names and seats only, never a position or a personal figure.
import type { Db } from "../db";
import { deskPeople, type DeskPerson } from "../repo/desk-people";
import type { WorkspaceAccess } from "./access";

export type { DeskPerson };

export const whoCanOpen = (db: Db, access: WorkspaceAccess, now: Date): Promise<DeskPerson[]> =>
  deskPeople(db, access.workspaceId, now);
