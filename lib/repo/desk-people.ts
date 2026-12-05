// Alliance settings' "Who can open the desk" (issue 621's list, D181): the people of one workspace who hold a
// desk session that has not ended, or an allowlist entry that still runs, and are not blocked. A person with
// the leadership role is known only once they signed in, so the list says so.
import { and, asc, eq, exists, gt, isNull, ne, or, sql } from "drizzle-orm";

import type { Db } from "../db";
import { workspaceSessions, workspaceUsers } from "../schema";

export interface DeskPerson {
  /** The workspace user: what the R5's Remove names (issue 621). */
  id: number;
  name: string | null;
  /** An officer's session, or an allowlist entry that gives the officer's desk. */
  officer: boolean;
  /** The allowlist entry's end; null when none or it has none. */
  until: Date | null;
  /** An allowlist entry that still runs: what the R5's Remove ends (issue 621). */
  entry: boolean;
}

export async function deskPeople(db: Db, workspaceId: number, now: Date): Promise<DeskPerson[]> {
  const session = (tier?: "officer") =>
    db
      .select({ one: sql`1` })
      .from(workspaceSessions)
      .where(
        and(
          eq(workspaceSessions.workspaceUserId, workspaceUsers.id),
          eq(workspaceSessions.workspaceId, workspaceId),
          gt(workspaceSessions.expiresAt, now),
          tier ? eq(workspaceSessions.tier, tier) : ne(workspaceSessions.tier, "member"),
        ),
      );
  const entry = and(
    eq(workspaceUsers.allowlisted, true),
    or(isNull(workspaceUsers.allowlistExpiresAt), gt(workspaceUsers.allowlistExpiresAt, now)),
  );
  const rows = await db
    .select({
      id: workspaceUsers.id,
      name: sql<
        string | null
      >`coalesce(${workspaceUsers.chosenName}, ${workspaceUsers.displayName})`,
      officerSession: sql<boolean>`${exists(session("officer"))}`,
      entry: sql<boolean>`coalesce(${entry}, false)`,
      seat: workspaceUsers.allowlistSeat,
      until: workspaceUsers.allowlistExpiresAt,
    })
    .from(workspaceUsers)
    .where(
      and(
        eq(workspaceUsers.workspaceId, workspaceId),
        eq(workspaceUsers.blocked, false),
        or(exists(session()), entry),
      ),
    )
    .orderBy(asc(workspaceUsers.id));
  const people = rows.map((r) => ({
    id: r.id,
    name: r.name,
    // INVARIANT desk-people.read-only-mark: a read-only seat is never listed as an officer (D181).
    officer: r.officerSession || (r.entry && r.seat === "officer"),
    until: r.entry ? r.until : null,
    entry: r.entry,
  }));
  // Officers first, then read-only seats, so the seats stand out (the stable sort keeps each group's order).
  return people.sort((a, b) => Number(b.officer) - Number(a.officer));
}
