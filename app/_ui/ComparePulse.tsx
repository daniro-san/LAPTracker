// The compare page's server pulse (D57, issue 284, D86): events A and B on their 15-minute samples, lined
// up on the server clock so noon is noon in both, the whole events as the window. Each event's busiest 30
// minutes are named in a sentence. When either event has no samples the section is a muted frame with the
// reason and nothing is drawn. The window picker (a part of the events) is the next build; the read model
// already gives each event's slots and `bothCover` the slots both cover.
import { type Dictionary } from "@/lib/copy";
import { clockColumns, type EventClock } from "@/lib/fight-clock";
import type { EventComparison, EventPulse } from "@/lib/queries";
import { fill } from "@/lib/words";

import { Readout } from "./charts/Readout";
import { eventHead } from "./EventCompare";
import type { Clock } from "./format";
import { PulseLegend } from "./LivePulse";
import { busiestText, peakKills, PulseDetails, PulseStrip, stripsReadout } from "./PulseStrip";
import { LABEL } from "./StatTable";

type Side = "a" | "b";
const LETTER: Record<Side, string> = { a: "A", b: "B" };

const Heading = ({ text }: { text: string }) => (
  <h2 id="compare-pulse" className="font-subhead text-display-sm">
    {text}
  </h2>
);

/** The section when either event has no slots: the reason in a muted frame, and nothing drawn. */
const Off = ({ title, reason }: { title: string; reason: string }) => (
  <section aria-labelledby="compare-pulse" className="mb-4 border-y border-rule py-3">
    <Heading text={title} />
    <p className="mt-2 rounded-sm border border-dashed border-rule px-3 py-2 text-body-sm text-ink/70">
      {reason}
    </p>
  </section>
);

/** Both events' strips on one clock, with one readout for both at the chosen slot (D158 rule 7 (a)). */
function Strips(props: {
  own: Record<Side, EventClock>;
  columns: ReturnType<typeof clockColumns>;
  /** One scale for both: the most kills either event gained in a slot. */
  peak: number;
  everyMin: number;
  clock: Clock;
  copy: Dictionary;
  locale: string;
  label: (k: Side) => string;
}) {
  const { own, columns, everyMin, clock, copy, locale } = props;
  const sides: Side[] = ["a", "b"];
  return (
    <Readout
      id="compare"
      {...stripsReadout(
        columns,
        sides.map((k) => ({ short: LETTER[k], clock: own[k] })),
        everyMin,
        clock,
        copy,
        locale,
      )}
      words={{ earlier: copy.ledger.readoutEarlier, later: copy.ledger.readoutLater }}
    >
      <div className="mt-3 grid gap-4">
        {sides.map((k) => (
          <div key={k}>
            <p className="font-medium">{props.label(k)}</p>
            <p className="mb-2 text-body-sm tabular-nums text-ink/70">
              {busiestText(own[k], everyMin, clock, copy, locale)}
            </p>
            <PulseStrip
              columns={columns}
              clock={own[k]}
              peak={props.peak}
              everyMin={everyMin}
              zone={clock}
              copy={copy}
              locale={locale}
            />
          </div>
        ))}
      </div>
    </Readout>
  );
}

export function ComparePulse({
  data,
  pulses,
  everyMin,
  details,
  clock,
  copy,
  locale,
}: {
  data: EventComparison;
  pulses: Record<Side, EventPulse>;
  everyMin: number;
  /** The `chart-details` flag (D91): off, no figures table under the strips. */
  details: boolean;
  clock: Clock;
  copy: Dictionary;
  locale: string;
}) {
  const l = copy.ledger;
  // A sampled event whose Start or samples cannot be read has no slots: it is off here too.
  const readable = (c: EventPulse["clock"]) => (c && c.slots.length > 0 ? c : null);
  const [a, b] = [readable(pulses.a.clock), readable(pulses.b.clock)];
  if (!a || !b) {
    const off = !a && !b ? l.comparePulseOffBoth : !a ? l.comparePulseOffA : l.comparePulseOffB;
    const when = eventHead(!a ? data.a : data.b, !a ? data.b : data.a, clock);
    return <Off title={l.livePulse} reason={fill(off, { min: everyMin, when })} />;
  }
  const span = 2 * everyMin;
  const own = { a, b };
  const all = [own.a, own.b];
  const columns = clockColumns(all);
  const peak = peakKills(all);
  const sides: Side[] = ["a", "b"];
  const label = (k: Side) =>
    `${LETTER[k]} · ${eventHead(data[k], data[k === "a" ? "b" : "a"], clock)}`;
  return (
    <section aria-labelledby="compare-pulse" className="mb-4 border-y border-rule py-3">
      <Heading text={l.livePulse} />
      <p className="text-body-sm text-ink/70">
        {fill(l.comparePulseHelp, { min: everyMin, span })}
      </p>
      <p className={`mt-1 ${LABEL}`}>{clock.zone}</p>
      <Strips {...{ own, columns, peak, everyMin, clock, copy, locale, label }} />
      <div className="mt-2 text-body-sm text-ink/70">
        <PulseLegend pulse={all.flatMap((c) => c.slots)} copy={copy} />
      </div>
      {details && (
        <PulseDetails
          columns={columns}
          events={sides.map((k) => ({ key: k, label: label(k), clock: own[k] }))}
          clock={clock}
          everyMin={everyMin}
          copy={copy}
          locale={locale}
          lead={l.livePulse}
        />
      )}
    </section>
  );
}
