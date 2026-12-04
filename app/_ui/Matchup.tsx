// The event page's KvK matchup (D152, issue 306): our top n alliances and the opponent's at the Start, side by
// side, and from Start to End over the members in both readings. Alliance-level figures only, the same neutral
// colours for both sides, no chart (D68). In a column narrower than 36rem (a phone, or the ledger's margin column
// from 1280 px, issue 1172) each part is one table, a row per measure and a column per server, so the two
// figures sit side by side (D158); in a wider one the two cards stand side by side.
import { SERVER } from "@/config/alliances";
import { type Dictionary } from "@/lib/copy";
import type { Side, SideAlliance } from "@/lib/kvk";
import type { EventMatchup } from "@/lib/queries/kvk";
import { asOfText } from "@/lib/tracker-time";
import { fill } from "@/lib/words";

import { AsOf, publicAsOf } from "./AsOf";
import { allianceLabel, compact, signOf, type Clock } from "./format";
import { lateStartLine } from "./kills-context";
import { requestClock, requestCopy, requestLocale } from "./locale";

type Words = Dictionary["kvk"];

const signed = (n: number, locale: string) => `${signOf(n)}${compact(Math.abs(n), locale)}`;
/** A kills gain; "—" when unknown (D173: never shown as 0). */
const gained = (n: number | null, locale: string) => (n === null ? "—" : `+${compact(n, locale)}`);

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-0.5">
      <dt className="text-ink/80">{label}</dt>
      <dd className="font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

interface PairRow {
  label: string;
  values: [string, string];
}

/** In a narrow column: a row per measure, a column per server named in its head; each side's note (its tracker
 * time, how many were read or counted) on a line under the table, so the heads stay one line (issue 1172). */
function PairTable(props: {
  caption: string;
  heads: [string, string];
  notes: string[];
  rows: PairRow[];
}) {
  const cell = "py-1 pl-2 text-right align-top";
  return (
    <div className="@xl:hidden">
      <table className="mt-2 w-full border-collapse text-body-sm tabular-nums">
        <caption className="sr-only">{props.caption}</caption>
        <thead>
          <tr className="border-b border-rule">
            <td />
            {props.heads.map((h, i) => (
              <th key={i} scope="col" className={`${cell} whitespace-nowrap font-semibold`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {props.rows.map((r) => (
            <tr key={r.label} className="border-b border-rule last:border-0">
              <th scope="row" className="py-1 text-left align-top font-normal text-ink/80">
                {r.label}
              </th>
              {r.values.map((v, i) => (
                <td key={i} className={`${cell} font-semibold`}>
                  {v}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {props.notes.map((note, i) => (
        <p key={note} className={`text-body-sm text-ink/70 ${i === 0 ? "mt-1" : ""}`}>
          <Parts text={note} />
        </p>
      ))}
    </div>
  );
}

/** Each side's name over its column. */
const headsOf = (k: Words, sides: Sides) =>
  sides.map((s) => fill(k.side, { server: s.server })) as [string, string];

/** `Server 326: As of 10:01 server time · 2 of 2 alliances read`; none for a side with nothing to say. */
const notesOf = (k: Words, sides: Sides, noteOf: (s: Shown) => string) =>
  sides.flatMap((s) => {
    const note = noteOf(s);
    return note ? [`${fill(k.side, { server: s.server })}: ${note}`] : [];
  });

/** One side at the Start: its four figures. */
function StartCard(props: {
  server: number;
  side: Side;
  asOf: string | null;
  note: string | null;
  locale: string;
  k: Words;
}) {
  const { side, k, locale } = props;
  return (
    <div
      className="drawn-card px-3 py-2"
      role="group"
      aria-label={fill(k.side, { server: props.server })}
    >
      <h3 className="font-semibold">{fill(k.side, { server: props.server })}</h3>
      <AsOf text={props.asOf} />
      {props.note && <p className="text-body-sm text-ink/70">{props.note}</p>}
      <dl className="mt-1 text-body-sm">
        <Figure label={k.might} value={compact(side.might, locale)} />
        <Figure label={k.kills} value={compact(side.kills, locale)} />
        <Figure
          label={k.killsPer1B}
          value={side.killsPer1B === null ? "—" : compact(side.killsPer1B, locale)}
        />
        <Figure
          label={k.heavy}
          value={fill(k.heavyValue, { h: side.heavy, m: compact(side.members, locale) })}
        />
      </dl>
    </div>
  );
}

/** One side from Start to End: how many alliances it counts, over how many members, and the two sums. */
function ChangeCard(props: { server: number; side: Side; n: number; locale: string; k: Words }) {
  const { side, k, locale } = props;
  const change = side.change;
  if (!change) return null;
  return (
    <div
      className="drawn-card px-3 py-2"
      role="group"
      aria-label={`${fill(k.side, { server: props.server })} · ${k.change}`}
    >
      <h3 className="font-semibold">{fill(k.side, { server: props.server })}</h3>
      <p className="text-body-sm text-ink/70">
        {fill(k.counted, { c: change.counted, n: props.n })} ·{" "}
        {fill(k.overMembers, { m: compact(change.members, locale) })}
      </p>
      {change.counted > 0 && (
        <dl className="mt-1 text-body-sm">
          <Figure label={k.mightChange} value={signed(change.might, locale)} />
          <Figure label={k.killsGained} value={gained(change.kills, locale)} />
        </dl>
      )}
    </div>
  );
}

/** A line of `label value · label value` parts: a part never splits, a narrow column breaks between them. */
function Parts({ text }: { text: string }) {
  return text.split(" · ").map((part, i) => (
    <span key={part}>
      {i > 0 && " · "}
      <span className="whitespace-nowrap">{part}</span>
    </span>
  ));
}

/** One side's alliances, ranked by might at the Start, with their Start to End once the End has run. */
function AllianceList(props: {
  server: number;
  alliances: SideAlliance[];
  ended: boolean;
  locale: string;
  k: Words;
}) {
  const { k, locale } = props;
  return (
    <div>
      <h4 className="font-semibold">{fill(k.side, { server: props.server })}</h4>
      <ol className="mt-1 grid gap-1.5">
        {props.alliances.map((a, i) => (
          <li key={a.unionId} className="text-body-sm">
            <span className="flex gap-2">
              <span className="w-6 shrink-0 tabular-nums text-ink/70">#{i + 1}</span>
              <bdi className="min-w-0 flex-1 truncate">{allianceLabel(a.tag, a.name)}</bdi>
            </span>
            <span className="block pl-8 tabular-nums text-ink/80">
              <Parts
                text={`${k.might} ${compact(a.might, locale)} · ${k.kills} ${compact(a.kills, locale)}`}
              />
            </span>
            {props.ended && (
              <span className="block pl-8 tabular-nums text-ink/80">
                {a.change ? (
                  <Parts
                    text={fill(k.changeLine, {
                      might: signed(a.change.might, locale),
                      kills: gained(a.change.kills, locale),
                    })}
                  />
                ) : (
                  k.noChange
                )}
              </span>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

type Sides = [Shown, Shown];
interface Shown {
  server: number;
  side: Side;
  /** The shared "as of" line: the side's Start tracker times (issue 1034). */
  asOf: string | null;
  note: string | null;
}

/** Both sides at the Start in one table, in a narrow column. */
function StartTable(props: { sides: Sides; locale: string; k: Words }) {
  const { sides, k, locale } = props;
  const both = (f: (side: Side) => string): [string, string] => [
    f(sides[0].side),
    f(sides[1].side),
  ];
  return (
    <PairTable
      caption={k.title}
      heads={headsOf(k, sides)}
      notes={notesOf(k, sides, (s) => [s.asOf, s.note].filter(Boolean).join(" · "))}
      rows={[
        { label: k.might, values: both((s) => compact(s.might, locale)) },
        { label: k.kills, values: both((s) => compact(s.kills, locale)) },
        {
          label: k.killsPer1B,
          values: both((s) => (s.killsPer1B === null ? "—" : compact(s.killsPer1B, locale))),
        },
        {
          label: k.heavy,
          values: both((s) => fill(k.heavyValue, { h: s.heavy, m: compact(s.members, locale) })),
        },
      ]}
    />
  );
}

/** Both sides from Start to End in one table, in a narrow column; a side with nothing counted reads "—". */
function ChangeTable(props: { sides: Sides; n: number; locale: string; k: Words }) {
  const { sides, k, locale } = props;
  const both = (f: (c: NonNullable<Side["change"]>) => string): [string, string] =>
    [sides[0].side.change, sides[1].side.change].map((c) => (c && c.counted > 0 ? f(c) : "—")) as [
      string,
      string,
    ];
  return (
    <PairTable
      caption={k.change}
      heads={headsOf(k, sides)}
      notes={notesOf(k, sides, ({ side: { change: c } }) =>
        c
          ? `${fill(k.counted, { c: c.counted, n: props.n })} · ${fill(k.overMembers, { m: compact(c.members, locale) })}`
          : "",
      )}
      rows={[
        { label: k.mightChange, values: both((c) => signed(c.might, locale)) },
        { label: k.killsGained, values: both((c) => gained(c.kills, locale)) },
      ]}
    />
  );
}

/** Under the change, each side whose latest Start tracker time is after the event began (issue 1123,
 * lib/late-start.ts): its kills gained leave out the kills from before then. */
export function matchupLateLines(
  sides: readonly { server: number; side: Pick<Side, "at"> }[],
  event: { eventAtUtc: Date; manual: boolean },
  clock: Clock,
  copy: Dictionary,
): string[] {
  return sides.flatMap((s) => {
    const late = lateStartLine([{ n: 1, at: s.side.at?.[1] }], event, clock, copy);
    return late ? [`${fill(copy.kvk.side, { server: s.server })}: ${late}`] : [];
  });
}

/** The heading the results row links to. */
export const MATCHUP_ID = "matchup-h";

/** The section, in the request's language and on its clock. */
export async function Matchup(props: {
  data: EventMatchup;
  /** When the End is due, for the line shown before it runs. */
  endAt: Date;
  /** The event, for the late-Start line (issue 1123): a side whose latest Start tracker time is after it began. */
  event: { eventAtUtc: Date; manual: boolean };
}) {
  const [clock, copy, locale] = await Promise.all([requestClock(), requestCopy(), requestLocale()]);
  const { data } = props;
  const k = copy.kvk;
  const { n, us, them } = data.matchup;
  const failed = data.tags - data.read;
  const coverage = fill(k.tagsRead, { read: data.read, k: data.tags });
  const asOf = (side: Side) => asOfText({ at: side.at }, clock, publicAsOf(copy), props.endAt);
  const sides: Sides = [
    { server: SERVER, side: us, asOf: asOf(us), note: null },
    { server: data.server, side: them, asOf: asOf(them), note: coverage },
  ];
  return (
    <section aria-labelledby={MATCHUP_ID} className="@container mt-8">
      <h2 id={MATCHUP_ID} className="scroll-mt-header font-subhead text-display-md">
        {k.title}
      </h2>
      <p className="text-body-sm text-ink/70">
        {fill(k.versus, { us: SERVER, them: data.server, n })}
        {failed > 0 && ` · ${coverage}`}
      </p>
      <StartTable sides={sides} locale={locale} k={k} />
      <div className="mt-2 hidden max-w-3xl gap-3 @xl:grid @xl:grid-cols-2">
        {sides.map((s) => (
          <StartCard key={s.server} {...s} locale={locale} k={k} />
        ))}
      </div>
      <p className="mt-2 text-body-sm text-ink/70">{k.help}</p>
      <h3 className="mt-4 font-subhead text-display-sm">{k.change}</h3>
      {data.ended ? (
        <>
          <ChangeTable sides={sides} n={n} locale={locale} k={k} />
          <div className="mt-2 hidden max-w-3xl gap-3 @xl:grid @xl:grid-cols-2">
            {sides.map((s) => (
              <ChangeCard key={s.server} {...s} n={n} locale={locale} k={k} />
            ))}
          </div>
          {matchupLateLines(sides, props.event, clock, copy).map((line) => (
            <AsOf key={line} text={line} />
          ))}
          <p className="mt-2 text-body-sm text-ink/70">{k.changeHelp}</p>
        </>
      ) : (
        <p className="text-body-sm text-ink/70">
          {fill(k.changeLater, { time: clock.time(props.endAt) })}
        </p>
      )}
      <details className="group/more mt-3 border-t border-rule">
        <summary className="details-bar flex min-h-11 cursor-pointer items-center gap-2 font-medium [&::-webkit-details-marker]:hidden">
          <span className="drawn-frame-soft tint-button inline-flex min-h-11 items-center gap-1 px-3 text-plum group-open/more:bg-plum/10">
            {k.byAlliance}
            <span
              aria-hidden="true"
              className="transition-transform duration-150 group-open/more:rotate-180 motion-reduce:transition-none"
            >
              ▾
            </span>
          </span>
        </summary>
        <div className="mt-2 grid gap-4 @xl:grid-cols-2">
          {sides.map((s) => (
            <AllianceList
              key={s.server}
              server={s.server}
              alliances={s.side.alliances}
              ended={data.ended}
              locale={locale}
              k={k}
            />
          ))}
        </div>
      </details>
    </section>
  );
}
