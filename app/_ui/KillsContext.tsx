// The lines under an alliance's kills gain (issue 924, app/_ui/kills-context.ts): the KvK's part from its own
// time with its tracker times, then how many members gained kills; first, a Start read after the event began
// (issue 960, lib/late-start.ts). Real text, numbers through `Num` so the
// "Exact numbers" switch applies. No percent (D173: a gain counts members, not the stored total).
import { Fragment, type ReactNode } from "react";

import type { Dictionary } from "@/lib/copy";
import { fill } from "@/lib/words";

import { AsOf } from "./AsOf";
import { DrilldownLink } from "./DrilldownLink";
import { signOf } from "./format";
import type { KillsContext } from "./kills-context";
import { Num } from "./Num";

type Kvk = NonNullable<KillsContext["kvk"]>;

/** `+95K from 12:00, when the KvK opened`, or the no-reading line. */
function KvkText({ kvk, copy }: { kvk: Kvk; copy: Dictionary }) {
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
    </>
  );
}

/** The KvK line, then `Tracker data: 12:01 to 15:17 server time` on its own line (Event vs event). */
export function KvkPartLine({ kvk, copy }: { kvk: Kvk; copy: Dictionary }) {
  return (
    <>
      <KvkText kvk={kvk} copy={copy} />
      <AsOf text={kvk.tracker} />
    </>
  );
}

/** `11 of 11 members gained kills`, then on a ledger row `· Per-member kills →` (issue 900), a link over the
 * row's own link with a 44 px target (`-my-3`), as the roster counts are. */
function TurnoutText({ context, copy }: { context: KillsContext; copy: Dictionary }) {
  const { turnout, perMember } = context;
  if (!turnout) return null;
  const text = fill(copy.merge.turnout, { gainers: turnout.gainers, n: turnout.counted });
  if (!perMember) return <>{text}</>;
  return (
    <>
      {text}
      {" · "}
      <DrilldownLink
        href={perMember}
        surface="ledger"
        kind="kills"
        count={turnout.gainers}
        className="text-link relative z-10 -my-3 inline-flex min-h-11 items-center gap-1"
      >
        {copy.killsContext.perMember}
        <span aria-hidden="true">→</span>
      </DrilldownLink>
    </>
  );
}

/**
 * The lines in small muted text. Stacked by default (a phone's card); `inline`: one line joined by ` · `,
 * `+572K from 12:00, when the KvK opened · 11 of 11 members gained kills · Tracker data: 12:00 to 14:00 server time`
 * (a wide row). `className` sets the display of the inline form.
 */
export function KillsContextLines({
  context,
  copy,
  className = "",
  inline = false,
}: {
  context: KillsContext;
  copy: Dictionary;
  className?: string;
  inline?: boolean;
}) {
  const { kvk, turnout, late } = context;
  const turnoutText = turnout && <TurnoutText context={context} copy={copy} />;
  const tracker = kvk?.tracker;
  const kvkNode = kvk && <KvkText kvk={kvk} copy={copy} />;
  const parts: ReactNode[] = (
    inline ? [late, kvkNode, turnoutText, tracker] : [late, kvkNode, tracker, turnoutText]
  ).filter((p) => p !== null && p !== undefined && p !== "");
  if (parts.length === 0) return null;
  const base = "text-xs font-normal text-ink/70";
  if (inline)
    return (
      <span className={`${base} ${className}`}>
        {/* The KvK part may wrap; the short parts after it break only at a separator. */}
        {parts.map((p, i) => (
          <Fragment key={i}>
            {i > 0 && " · "}
            <span className={i > 0 ? "whitespace-nowrap" : ""}>{p}</span>
          </Fragment>
        ))}
      </span>
    );
  return (
    <span className={`block ${base} ${className}`}>
      {parts.map((p, i) => (
        <span key={i} className="block">
          {p}
        </span>
      ))}
    </span>
  );
}
