// alliance_snapshots and their member_snapshots, which are only ever written together.
import { and, desc, eq, inArray, isNotNull } from "drizzle-orm";

import type { Db } from "../db";
import { allianceSnapshots, memberSnapshots, playerFrames } from "../schema";
import { claimedWrite, type RunClaim } from "./claim";
import type { AllianceRow, AllianceRowStatus, MemberRow } from "./index";
import { recordFrames } from "./player-frames";
import { codeOnly } from "./write-failed";

export async function listAllianceRows(db: Db, snapshotId: number): Promise<AllianceRowStatus[]> {
  return db
    .select({
      unionId: allianceSnapshots.unionId,
      tag: allianceSnapshots.tag,
      isFresh: allianceSnapshots.isFresh,
      error: allianceSnapshots.error,
    })
    .from(allianceSnapshots)
    .where(eq(allianceSnapshots.snapshotId, snapshotId));
}

export async function insertAllianceRow(
  db: Db,
  claim: RunClaim,
  row: AllianceRow,
  members: MemberRow[],
): Promise<void> {
  const { raw, ...fields } = row;
  const write = () =>
    claimedWrite(db, claim, async (tx) => {
      const [inserted] = await tx
        .insert(allianceSnapshots)
        .values({ ...fields, snapshotId: claim.id, rawJson: raw ?? null })
        .returning({ id: allianceSnapshots.id });
      if (!inserted || members.length === 0) return;
      await tx
        .insert(memberSnapshots)
        .values(members.map((m) => ({ ...m, allianceSnapshotId: inserted.id })));
      await recordFrames(tx, members, row.sourceUpdatedAt);
    });
  await codeOnly("alliance_snapshots", write);
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
/** A map square for the int[] columns; anything else is null, so an odd value never fails the row. */
const square = (v: unknown) => (Number.isSafeInteger(v) ? (v as number) : null);

/** Each member's map place from the read's raw members (D163), by uid. */
function placesOf(raw: unknown): Map<number, { x: number | null; y: number | null }> {
  const list = (raw as { members?: unknown } | null)?.members;
  if (!Array.isArray(list)) return new Map();
  return new Map(
    list.flatMap((m: { uid?: unknown; x?: unknown; y?: unknown }) => {
      const uid = num(m?.uid);
      return uid === null ? [] : [[uid, { x: square(m.x), y: square(m.y) }] as const];
    }),
  );
}

/** A sample's row (D69): the members as D60's parallel arrays (a null power or kills stays null, D15), with
 * their map places (D163) and the full answer in raw_json (D170), no member_snapshots rows. An error row
 * has no arrays and no answer. */
export async function insertSampleRow(
  db: Db,
  snapshotId: number,
  row: AllianceRow,
  members: MemberRow[],
): Promise<void> {
  const { raw, ...fields } = row;
  const at = placesOf(raw);
  const arrays = row.error === null && {
    memberUids: members.map((m) => m.uid),
    memberNames: members.map((m) => m.name),
    // Drizzle types the elements as numbers; a null stays null in the array.
    memberPower: members.map((m) => m.power) as number[],
    memberKills: members.map((m) => m.kills) as number[],
    memberX: members.map((m) => at.get(m.uid)?.x ?? null) as number[],
    memberY: members.map((m) => at.get(m.uid)?.y ?? null) as number[],
  };
  const values = { ...fields, snapshotId, rawJson: raw ?? null, ...arrays };
  await codeOnly("alliance_snapshots", async () => {
    await db.insert(allianceSnapshots).values(values);
  });
}

/** Used only by a forced re-run, which collects the whole snapshot again. */
export async function clearAllianceRows(db: Db, claim: RunClaim): Promise<void> {
  await claimedWrite(db, claim, async (tx) => {
    const ids = tx
      .select({ id: allianceSnapshots.id })
      .from(allianceSnapshots)
      .where(eq(allianceSnapshots.snapshotId, claim.id));
    await tx.delete(memberSnapshots).where(inArray(memberSnapshots.allianceSnapshotId, ids));
    await tx.delete(allianceSnapshots).where(eq(allianceSnapshots.snapshotId, claim.id));
  });
}

/** The player's photo URL from their newest roster row and their current frame; nulls when there is none.
 * The URL is never served (D22, D65). */
export async function findPhoto(
  db: Db,
  uid: number,
): Promise<{ avatarUrl: string | null; frameId: number | null }> {
  const [row] = await db
    .select({ avatarUrl: memberSnapshots.avatarUrl, frameId: playerFrames.frameId })
    .from(memberSnapshots)
    .leftJoin(playerFrames, eq(playerFrames.uid, memberSnapshots.uid))
    .where(eq(memberSnapshots.uid, uid))
    .orderBy(desc(memberSnapshots.id))
    .limit(1);
  return row ?? { avatarUrl: null, frameId: null };
}

/** A re-run without force (D62): the rows whose read failed go, so the run reads those alliances again;
 * with `stale` (D63) the stale rows go too (an error row is never fresh). The rest stay. Error rows have
 * no members; the delete covers them anyway. */
export async function clearFailedAllianceRows(
  db: Db,
  claim: RunClaim,
  stale: boolean,
): Promise<void> {
  const failed = and(
    eq(allianceSnapshots.snapshotId, claim.id),
    stale ? eq(allianceSnapshots.isFresh, false) : isNotNull(allianceSnapshots.error),
  );
  await claimedWrite(db, claim, async (tx) => {
    const ids = tx.select({ id: allianceSnapshots.id }).from(allianceSnapshots).where(failed);
    await tx.delete(memberSnapshots).where(inArray(memberSnapshots.allianceSnapshotId, ids));
    await tx.delete(allianceSnapshots).where(failed);
  });
}
