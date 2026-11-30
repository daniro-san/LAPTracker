// /admin's "Where we fought" card (issue 941, D174): the next scheduled event once its row exists and the 4
// before it, each with its side (a KvK only) and the server it was fought on, as the owner set them. Read
// after the page's own isAdmin() check. English only (D48).
import { copy } from "@/lib/copy";
import { getEnv } from "@/lib/env";
import { withPageDb } from "@/lib/page";
import { adminFought } from "@/lib/queries/admin-kvk";
import { nextKvk } from "@/lib/schedule";
import { fill } from "@/lib/words";

import type { Clock } from "../format";
import { FoughtForm } from "./FoughtForm";
import { AdminSection } from "./parts";

const t = copy.admin.fought;

export async function FoughtCard({ now, clock }: { now: Date; clock: Clock }) {
  const env = getEnv();
  const rows = await withPageDb((db) => adminFought(db, nextKvk(now, env).eventAtUtc, env));
  const choices = rows.map((r) => ({
    id: r.id,
    label: fill(t.option, { day: clock.weekday(r.at), kind: t.kinds[r.kvk ? "kvk" : "ooc"] }),
    kvk: r.kvk,
    side: r.side,
    server: r.server,
  }));
  return (
    <AdminSection id="fought" title={t.title} help={t.help}>
      <FoughtForm choices={choices} />
    </AdminSection>
  );
}
