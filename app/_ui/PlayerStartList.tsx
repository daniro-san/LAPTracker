// /players' starting list (issue 906): under the empty search field, the home event's biggest member changes,
// the same lists the home page's Biggest changes shows for members, so a new visitor has players to open before
// typing a name. Only once the event has its End: the lists before it are "so far" figures that need the
// home page's reading times beside them. Nothing when no list has a row, or while the End leaves out an alliance
// (`coverageText`): the event page says so beside its lists; a starting list would just look complete.
import Link from "next/link";

import type { Dictionary } from "@/lib/copy";
import type { MemberMover, MoverLists } from "@/lib/queries";
import type { Coverage } from "@/lib/queries/coverage";

import { coverageText } from "./CoverageNote";
import { eventLabel, type LabeledEvent } from "./EventLabel";
import type { Clock } from "./format";
import { memberScope } from "./mover-lists";
import { Movers } from "./Movers";

export function PlayerStartList({
  event,
  movers,
  coverage,
  clock,
  copy,
}: {
  event: LabeledEvent & { id: number; several?: boolean; snapshots: readonly { phase: string }[] };
  movers: MoverLists<MemberMover> | null;
  coverage: Coverage | null;
  clock: Clock;
  copy: Dictionary;
}) {
  const ended = event.snapshots.some((s) => s.phase === "after");
  if (!ended || coverageText(coverage, new Map(), copy) !== null) return null;
  if (!movers || Object.values(movers).every((list) => list.length === 0)) return null;
  return (
    <Movers
      scopes={[memberScope(movers, null)]}
      several={event.several}
      title={copy.search.movers}
      note={
        <p className="mb-2 text-body-sm">
          <Link
            href={`/events/${event.id}`}
            className="text-link inline-flex min-h-11 items-center"
          >
            {eventLabel(event, clock, copy)}
            <span aria-hidden="true">&nbsp;›</span>
          </Link>
        </p>
      }
    />
  );
}
