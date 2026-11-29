// Test-only: one invented window with someone in every status a true line can have, and both sides' answers
// for one of its planned ranges (lib/kills-check.ts).
import { sql } from "drizzle-orm";

import type { Db } from "./db";
import type { KillsReading } from "./kills";
import { KILLS_ANSWER_SQL, KILLS_CALC_SQL } from "./kills-calc-sql";
import { KILLS_PLAN_SQL } from "./kills-check-sql";
import type { SqlAnswer } from "./kills-compare";
import { BLUE, GREEN, reading, RED, row } from "./kills.test-helpers";
import { eventKills, killsTotals } from "./queries/kills";

export const SECRET_KILLS = 73_190_000;
/** A Start, three samples and an End, with someone in every status and RED not read at 13:00. */
export const READINGS: KillsReading[] = [
  reading("start", [
    row(RED, 0, { 1: SECRET_KILLS, 2: 5, 3: null, 4: 9, 5: 70, 6: 1, 11: null }),
    row(BLUE, 1, { 20: 100, 21: 3 }),
    row(GREEN, 1, { 30: 1 }),
  ]),
  reading("2026-01-01T14:00Z", [
    row(RED, 60, { 1: SECRET_KILLS + 11, 2: 8, 3: 4, 5: 90, 6: 2, 11: null }),
    row(BLUE, 61, { 20: 101, 21: 3, 6: 2 }),
    row(GREEN, 61, { 30: 1 }),
  ]),
  reading("2026-01-01T15:00Z", [row(BLUE, 121, { 20: 130 }), row(GREEN, 121, { 30: 1, 2: 8 })]),
  reading("2026-01-01T16:00Z", [
    row(RED, 180, { 1: SECRET_KILLS + 20, 3: 10, 5: 80, 11: null }),
    row(BLUE, 181, { 20: 130, 21: 9 }),
  ]),
  reading("end", [
    row(RED, 240, { 1: SECRET_KILLS + 60, 3: 12, 5: 95, 7: 4, 11: null }),
    row(BLUE, 241, { 20: 160, 21: 10, 2: 30 }),
    row(GREEN, 241, { 30: 4, 6: 7 }),
  ]),
];
/** Both sides' answers for one planned range. */
export async function bothSides(db: Db, eventId: number, n: number) {
  const picked = `with picked(event_id, window_n) as (values (${eventId}, 1)), ${KILLS_PLAN_SQL}`;
  const plan = await db.execute<{ n: number; from_key: string; to_key: string }>(
    sql.raw(`${picked} select * from plan where n = ${n}`),
  );
  const range = plan.rows[0];
  if (!range) throw new Error(`no range ${n}`);
  const answers = await db.execute<{ answer: SqlAnswer }>(
    sql.raw(
      `${picked}, targets as (select event_id, window_n, from_id, to_id from plan where n = ${n}), ${KILLS_CALC_SQL} ${KILLS_ANSWER_SQL}`,
    ),
  );
  const keys = { from: range.from_key, to: range.to_key };
  const result = await eventKills(db, eventId, keys.from, keys.to);
  const totals = (await killsTotals(db, eventId, [keys]))?.[0];
  const answer = answers.rows[0]?.answer;
  if (!answer || !result || !totals) throw new Error("no answer");
  return { answer, result, totals };
}
