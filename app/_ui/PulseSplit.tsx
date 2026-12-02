// One 15-minute interval's kills split by alliance: the next level of the server pulse, in the chart's place
// under its path (D158 rule 7 (b)), and a fight-clock slot's detail under its strip (rule 7 (a), issue 903).
// The interval's total and its biggest alliance come first; then each alliance is one bar, its share of the
// gains, the kills written beside it, most first, the row a link to that alliance's members by kills when
// `href` is given. The parts are the ones `serverPulse` added up for the interval (`PulseSlot.parts`), so the
// total is the interval's own figure; the lines under the list say how many of the event's alliances it
// counts, name the ones it leaves out (no fresh update at both times, or no known event total; on D173's figures,
// missing or unknown figures: an alliance not in the total from the Start is in no interval, issue 1124), and say
// when the fight clock counted a loss as 0. An event with several windows has no shares (D69): each bar is drawn
// against the biggest gain. Server-rendered, every number in HTML (D68).
import Link from "next/link";

import type { Dictionary } from "@/lib/copy";
import { D173_FIGURES_ON } from "@/lib/kills-switch";
import type { AlliancePart } from "@/lib/live";
import { fill } from "@/lib/words";

import { Bar } from "./charts/Bar";
import { compact, shareText } from "./format";

const signed = (n: number, locale: string) => `${n < 0 ? "−" : ""}${compact(n, locale)}`;

/** One alliance: its name, its kills and its share of the gains, over its bar; a 44 px link when `href`. */
function SplitRow(props: {
  label: string;
  kills: number;
  /** The share as text; null shows none. */
  share: string | null;
  bar: number;
  href: string | undefined;
  locale: string;
}) {
  const { label, kills, share, bar, href, locale } = props;
  const body = (
    <>
      <span className="flex flex-wrap items-baseline justify-between gap-x-3 text-body-sm">
        <span className={`min-w-0 ${href ? "underline" : ""}`}>{label}</span>
        <span className="whitespace-nowrap tabular-nums">
          <span className="font-semibold">{signed(kills, locale)}</span>
          {share !== null && <span className="ml-2 text-ink/70">{share}</span>}
        </span>
      </span>
      <Bar axis="row" share={bar} tone="bg-plum/60" className="mt-1 h-2 w-full bg-ink/10" />
    </>
  );
  return href ? (
    <Link href={href} prefetch={false} className="tint-button block min-h-11 py-1.5">
      {body}
    </Link>
  ) : (
    <div className="py-1.5">{body}</div>
  );
}

/** Under the list: how many alliances the interval counts, then each note that applies. */
function SplitNotes({ counted, notes }: { counted: string; notes: (string | false)[] }) {
  return (
    <>
      <p className="mt-2 border-t border-rule pt-2 text-body-sm tabular-nums">{counted}</p>
      {notes.map(
        (note, i) =>
          note && (
            <p key={i} className="text-body-sm text-ink/70">
              {note}
            </p>
          ),
      )}
    </>
  );
}

/** With several windows, or on D173's figures, an alliance left out can have been read: its kills are unknown
 * here (D15), or it is not in the total the bars are parts of (issue 1124). */
const leftOutLine = (l: Dictionary["ledger"], several: boolean) =>
  several || D173_FIGURES_ON ? l.noTotal : l.splitLeftOut;

export function PulseSplit({
  parts,
  kills,
  read,
  noTotal = [],
  several = false,
  times,
  labels,
  copy,
  locale,
  href,
}: {
  parts: readonly AlliancePart[];
  /** The interval's kills as its column draws them: the parts' sum, or 0 for a loss on the fight clock. */
  kills: number;
  /** The alliances the event's Start read: the ones not in `parts` were left out of this interval. */
  read: readonly number[];
  /** The alliances left out of every interval (`EventProgress.noTotal`). */
  noTotal?: readonly number[] | undefined;
  /** The event has several windows: no shares. */
  several?: boolean | undefined;
  /** Its two updates, "10:45" and "11:00". */
  times: { from: string; to: string };
  /** Each alliance's "[TAG] Name". */
  labels: ReadonlyMap<number, string>;
  copy: Dictionary;
  locale: string;
  /** Each alliance row's link: that alliance's members sorted by kills (the fight clock). */
  href?: (unionId: number) => string;
}) {
  const l = copy.ledger;
  const sum = parts.reduce((a, p) => a + p.kills, 0);
  // The bars and shares are of the gains: a loss counts as 0 there (said under the list), so no share
  // passes 100 % and they add up to the key's figure (D158).
  const gain = (p: AlliancePart) => Math.max(0, p.kills);
  const whole = parts.reduce((a, p) => a + gain(p), 0);
  const most = Math.max(0, ...parts.map(gain));
  const shareOf = (n: number) => (several ? null : n / whole);
  const rows = [...parts].sort((a, b) => b.kills - a.kills || a.unionId - b.unionId);
  const name = (id: number) => labels.get(id) ?? String(id);
  const counted = new Set(parts.map((p) => p.unionId));
  const all = new Set([...read, ...noTotal]);
  const out = [...all].flatMap((id) => (counted.has(id) ? [] : name(id))).join(", ");
  const lost = rows.filter((p) => p.kills < 0).map((p) => name(p.unionId));
  const top = rows[0];
  return (
    <div>
      <p className="mt-2 font-medium tabular-nums">
        {fill(l.splitSum, { kills: signed(sum, locale), span: `${times.from}–${times.to}` })}
      </p>
      {top && top.kills > 0 && (
        <p className="text-body-sm tabular-nums">
          {fill(l.splitBiggest, {
            name: name(top.unionId),
            kills: compact(top.kills, locale),
            share: shareText(shareOf(top.kills), locale),
          })}
        </p>
      )}
      {!several && (
        <p className="mt-2 text-body-sm text-ink/70">
          {fill(l.splitKey, { kills: signed(whole, locale) })}
        </p>
      )}
      <ul className="mt-1">
        {rows.map((p) => (
          <li key={p.unionId} className="border-t border-rule">
            <SplitRow
              label={name(p.unionId)}
              kills={p.kills}
              share={whole > 0 ? shareText(shareOf(gain(p)), locale) : null}
              bar={whole > 0 ? gain(p) / (several ? most : whole) : 0}
              href={href?.(p.unionId)}
              locale={locale}
            />
          </li>
        ))}
      </ul>
      <SplitNotes
        counted={fill(l.splitCounted, { n: parts.length, total: all.size })}
        notes={[
          out !== "" && fill(leftOutLine(l, several), { list: out, names: out }),
          !several && lost.length > 0 && fill(l.splitLossPart, { names: lost.join(", ") }),
          sum !== kills && l.splitLoss,
        ]}
      />
    </div>
  );
}
