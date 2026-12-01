// The lines under an alliance's kills gain (issue 924, app/_ui/kills-context.ts): the KvK's part from its own
// time with its tracker times, then how many members gained kills. Real text, numbers through `Num` so the
// "Exact numbers" switch applies. No percent (D173: a gain counts members, not the stored total).
import type { Dictionary } from "@/lib/copy";
import { fill } from "@/lib/words";

import { signOf } from "./format";
import type { KillsContext } from "./kills-context";
import { Num } from "./Num";

/** `+95K from 12:00, when the KvK opened`, then `Tracker data: 12:01 to 15:17` on its own line; or the
 * no-reading line. */
export function KvkPartLine({
  kvk,
  copy,
}: {
  kvk: NonNullable<KillsContext["kvk"]>;
  copy: Dictionary;
}) {
  const c = copy.killsContext;
  if (kvk.gain === null) return <>{fill(c.kvkNoReading, { time: kvk.time })}</>;
  const [before, after] = fill(c.kvkFrom, { time: kvk.time, gain: "{gain}" }).split("{gain}");
  return (
    <>
      {before}
      <span className="whitespace-nowrap font-medium">
        {signOf(kvk.gain)}
        <Num n={Math.abs(kvk.gain)} />
      </span>
      {after}
      {kvk.tracker && (
        <span className="block">{fill(copy.killsRange.trackerSpan, kvk.tracker)}</span>
      )}
    </>
  );
}

export function KillsContextLines({
  context,
  copy,
  className = "",
}: {
  context: KillsContext;
  copy: Dictionary;
  className?: string;
}) {
  const { kvk, turnout } = context;
  if (!kvk && !turnout) return null;
  return (
    <span className={`block text-xs font-normal text-ink/70 ${className}`}>
      {kvk && (
        <span className="block">
          <KvkPartLine kvk={kvk} copy={copy} />
        </span>
      )}
      {turnout && (
        <span className="block">
          {fill(copy.merge.turnout, { gainers: turnout.gainers, n: turnout.counted })}
        </span>
      )}
    </span>
  );
}
