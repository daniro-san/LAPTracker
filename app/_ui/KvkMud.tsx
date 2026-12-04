// The event page's Fighting in the mud (issue 1005, D163 amendment 2026-11-29c): per alliance, counts only,
// after a KvK's End, behind the `kvk-mud` flag (D91): `loadKvkMud` reads the flag, and with it off reads
// nothing. One collapsible block per fight reading; alliances in the ledger's order, with no highlight, sort
// or score (D75). No member, uid or place reaches this page. A reading opened counts as `public_view_changed`
// `mud` (issue 1064, `data-view-control`).
import { MUD } from "@/config/kvk-map";
import { isKvkEvent } from "@/lib/calendar-time";
import { getEnv } from "@/lib/env";
import { isOn, killsGainsPaused } from "@/lib/flags";
import { publicKvkMud, type MudAlliance, type PublicMud } from "@/lib/queries/kvk-mud";
import { fill } from "@/lib/words";

import { requestClock, requestCopy } from "./locale";
import { sharedRead } from "./public-reads";

/** The section's data, or null when the page has no section: not a KvK, the flag off or nothing to show. The
 * section and its link in the results row (`EventResults`) both use it, so the link never shows without it. */
export async function loadKvkMud(detail: {
  id: number;
  name: string;
  eventAtUtc: Date;
}): Promise<PublicMud | null> {
  if (!isKvkEvent({ name: detail.name, at: detail.eventAtUtc }, getEnv().SERVER_TZ)) return null;
  if (!(await isOn("kvk-mud"))) return null;
  const paused = await killsGainsPaused();
  return sharedRead("kvk-mud", [detail.id, paused], (db) => publicKvkMud(db, detail.id, paused));
}

/** The heading the results row links to. */
export const KVK_MUD_ID = "kvk-mud-h";

export async function KvkMud(props: {
  data: PublicMud;
  /** The ledger's alliance order. */
  order: readonly number[];
}) {
  const { data, order } = props;
  const [clock, copy] = await Promise.all([requestClock(), requestCopy()]);
  const k = copy.kvkMud;
  const rank = (a: MudAlliance) => {
    const i = order.indexOf(a.unionId);
    return i < 0 ? order.length : i;
  };
  const fights = new Map(data.kind === "counts" ? data.fights : []);
  return (
    <section aria-labelledby={KVK_MUD_ID} className="mt-8">
      <h2 id={KVK_MUD_ID} className="scroll-mt-header font-subhead text-display-md">
        {k.title}
      </h2>
      {data.kind === "noPlaces" ? (
        <p className="text-body-sm text-ink/70">{k.noPlaces}</p>
      ) : (
        <>
          <p className="max-w-3xl text-body-sm text-ink/70">{fill(k.lead, MUD)}</p>
          {data.readings.map((r) => (
            <details key={r.at.getTime()} className="mt-2 border-t border-rule">
              <summary
                data-view-control="mud"
                className="flex min-h-11 cursor-pointer items-center font-medium tabular-nums"
              >
                {clock.time(r.at)}
              </summary>
              <ul className="pb-2 text-body-sm">
                {r.alliances
                  .toSorted((a, b) => rank(a) - rank(b) || (a.tag ?? "").localeCompare(b.tag ?? ""))
                  .map((a) => (
                    <li key={a.unionId} className="flex min-h-11 flex-wrap items-center gap-x-2">
                      <span className="font-semibold">{a.tag ?? "—"}</span>
                      <span className="tabular-nums">
                        {fill(a.outside === null ? k.rowUnknown : k.row, {
                          n: a.inMud,
                          out: a.outside ?? 0,
                          m: fights.get(a.unionId) ?? 0,
                        })}
                      </span>
                    </li>
                  ))}
              </ul>
            </details>
          ))}
        </>
      )}
    </section>
  );
}
