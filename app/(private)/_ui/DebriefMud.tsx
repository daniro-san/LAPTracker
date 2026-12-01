// The KvK debrief's names (issues 1088, 1114): a member's name, which chooses them on the KvK map when it is on
// the page, and a Fighting in the mud reading row that opens, in a native <details>, its members in the mud,
// fighting outside and fighting with no place known. Each group in name order with nothing beside a name
// (D75); an empty group shows nothing, and a reading with nobody in any group does not open. Names are
// ph-no-capture.
import type { ReactNode } from "react";

import type { WorkspaceDictionary } from "@/lib/private/dictionary";
import type { DebriefMudReading } from "@/lib/private/kvk-debrief";
import { fill } from "@/lib/words";

import { Caret } from "./InsightsSets";
import { MapPickName } from "./MapPick";

/** A member's name: with the map on the page, a tap chooses them on it. */
export function Name({ uid, name, pick }: { uid: number; name: string; pick: boolean }) {
  return pick ? (
    <MapPickName uid={uid} name={name} className="font-semibold" />
  ) : (
    <bdi translate="no" className="min-w-0 truncate font-semibold">
      {name}
    </bdi>
  );
}

const GROUPS = [
  ["inMud", "debrief.mud.who.inMud"],
  ["outside", "debrief.mud.who.outside"],
  ["unknownPlace", "debrief.mud.who.unknownPlace"],
] as const;

/** Whether a reading names anyone. */
export const namesAnyone = (who: DebriefMudReading["who"]) =>
  GROUPS.some(([key]) => who[key].length > 0);

const LINE = "flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-3";

/** One reading: its counts (`children`), opening to its members when it names anyone. */
export function MudReadingRow(props: {
  who: DebriefMudReading["who"];
  t: WorkspaceDictionary;
  pick: boolean;
  children: ReactNode;
}) {
  const { who, t, pick, children } = props;
  if (!namesAnyone(who)) return <div className={`${LINE} py-1.5`}>{children}</div>;
  return (
    <details className="group/set">
      <summary className="tint-button flex min-h-11 cursor-pointer list-none items-baseline py-1.5 [&::-webkit-details-marker]:hidden">
        <span className={LINE}>{children}</span>
        <Caret />
      </summary>
      <div className="ph-no-capture ms-1 mb-2 border-s-2 border-plum/30 ps-3">
        {GROUPS.map(([key, label]) => {
          const names = who[key];
          if (names.length === 0) return null;
          const head = fill(t[label], { n: names.length });
          return (
            <div key={key} className="mt-1">
              <p className="font-semibold text-ink/80">{head}</p>
              <ul aria-label={head} className="flex flex-wrap gap-x-4">
                {names.map((p) => (
                  <li key={p.uid} className="flex min-h-11 min-w-0 items-center">
                    <Name {...p} pick={pick} />
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </details>
  );
}
