// The alliance page head's "This KvK" line (issue 904): while the site's current event (`homeEvent`) is a KvK
// that read this alliance, its kills gained from Start to End, or to the newest reading while there is no End
// ("so far"). Every figure is D173's (`loadEventGains`, through the D143 cache); an unknown gain, paused ones
// included (D173 point 8), says "not known", never 0. Then where it was fought (`publicFought`: nothing while
// neither side nor server is set), the gain's tracker times and, when its Start was read after the KvK began,
// lib/late-start.ts's line. Nothing while the D173 switch is off.
import type { Dictionary } from "@/lib/copy";
import type { KillsResult } from "@/lib/kills";
import type { EventSummary } from "@/lib/queries";
import { isDone } from "@/lib/queries/fight-clock";
import type { LaterStart } from "@/lib/queries/window-starts";
import type { ScheduleConfig } from "@/lib/schedule";
import { asOfText } from "@/lib/tracker-time";

import { AsOf, publicAsOf } from "./AsOf";
import { eventKind, publicFought } from "./event-index";
import type { Clock } from "./format";
import { lateStartOf } from "./kills-context";
import { Signed } from "./WeekKills";

type Kvk = Pick<
  EventSummary,
  "id" | "manual" | "eventAtUtc" | "side" | "foughtOnServer" | "snapshots"
>;

/** The site's current event (`homeId`) when it is a KvK and the newest event that read this alliance
 * (`newestId`); undefined otherwise. */
export function thisKvkOf<E extends Kvk>(
  events: readonly E[],
  homeId: number | null,
  newestId: number,
  cfg: Pick<ScheduleConfig, "SERVER_TZ">,
): E | undefined {
  const e = events.find((x) => x.id === homeId);
  return e && e.id === newestId && eventKind(e, cfg) === "kvk" ? e : undefined;
}

type Props = {
  kvk: Kvk | undefined;
  /** `loadEventGains`: undefined while the switch is off; null when no gain is known. */
  gains: KillsResult | null | undefined;
  /** `loadLaterStarts`: each alliance's Start time in the KvK's later windows. */
  later: readonly LaterStart[];
  unionId: number;
  clock: Clock;
  copy: Dictionary;
};

/** The alliance's gain with its tracker times and the late-Start line; all null when it has no known gain. */
function allianceLines({ kvk, gains, later, unionId, clock, copy }: Props & { kvk: Kvk }) {
  const a = gains?.alliances.find((x) => x.unionId === unionId);
  if (!a || a.gain === null) return { gain: null, tracker: null, late: null };
  return {
    gain: a.gain,
    tracker: asOfText({ from: a.fromAt, to: a.toAt }, clock, publicAsOf(copy)),
    late: lateStartOf(
      a.fromAt === null ? null : new Date(a.fromAt),
      kvk,
      later,
      unionId,
      clock,
      copy,
    ),
  };
}

export function ThisKvkLine(props: Props) {
  const { kvk, gains, copy } = props;
  if (!kvk || gains === undefined) return null;
  const p = copy.alliancePage;
  const { gain, tracker, late } = allianceLines({ ...props, kvk });
  const label = gain === null ? p.thisKvkNotKnown : isDone(kvk) ? p.thisKvk : p.thisKvkSoFar;
  const [before, after = ""] = label.split("{gain}");
  const fought = publicFought(kvk, copy);
  return (
    <div className="mt-2 text-body-sm">
      <p>
        {before}
        {gain !== null && <Signed n={gain} />}
        {after}
        {fought && <span className="text-ink/70"> · {fought}</span>}
      </p>
      <AsOf text={tracker} />
      {late && <p className="text-xs text-ink/70">{late}</p>}
    </div>
  );
}
