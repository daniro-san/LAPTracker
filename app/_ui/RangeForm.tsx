// Kills by time's From / To picker (2026-11-28): quick ranges as links (Last hour, Last 2 hours, Whole event),
// then a plain GET form of two selects over an event's readings (Start, each 15-minute sample, End) for any
// other range, so it works without JavaScript and the URL is the link to share. Used by the event page's
// server-wide list (server) and the alliance page's member list (client); no hooks. `Figures` is the two
// views' one row of totals, `RangeNotes` the lines under it. A quick range and the form's button carry
// `data-view-control`, so a tap counts as `public_view_changed` (issue 1064; app/_ui/PostHogAnalytics.tsx).
// `RangePager` is the server list's pages (issue 939).
import { buttonClass } from "@/lib/brand/components/Button";
import type { Dictionary } from "@/lib/copy";
import { RANGE_PARAMS } from "@/lib/queries/kills-range-params";
import { fill } from "@/lib/words";

import { Announce } from "./Announce";
import { AsOf } from "./AsOf";
import { InPlaceLink, QueryForm, SubmitDot } from "./InPlace";
import { Num } from "./Num";
import { SoFarLine } from "./SoFarLine";
import { LABEL } from "./StatTable";

/** The picker's readings, labelled, and the chosen range, as server props a client component can take. */
export interface RangeChoice {
  options: { key: string; label: string }[];
  from: string;
  to: string;
  /** The range as a "So far" line when it runs to the latest reading of an event with no End, else null. */
  soFar: string | null;
  /** The chosen range is the Start to the End, or to the latest reading while there is none. */
  isDefault: boolean;
  /** The later reading's label, for the compact rows' `Total at 14:00`. */
  toLabel: string;
  /** Quick ranges (`presetsOf`); one the event is too short for is left out. */
  presets: { label: string; from: string; to: string }[];
  /** `Start · 12:00 to 14:00 (server time)`. */
  span: string;
  /** D173 (`D173_FIGURES_ON`): `Tracker data: 11:58–12:01 to 13:59 server time`, the range's own data times
   * (`asOfText`, issue 1034). */
  tracker?: string;
  /** Lines under the picker: a reading the alliance lacks (with the nearest one as a link), windows. */
  notes: { text: string; link?: { from: string; to: string; label: string } }[];
}

const CHIP =
  "drawn-frame-soft tint-button inline-flex min-h-11 items-center px-3 text-sm font-medium";

/** The same page with another range and the `keep` params. */
function rangeHref(action: string, keep: Record<string, string>, from: string, to: string) {
  const [path, anchor] = action.split("#");
  const q = new URLSearchParams({ ...keep, [RANGE_PARAMS.from]: from, [RANGE_PARAMS.to]: to });
  return `${path}?${q}${anchor ? `#${anchor}` : ""}`;
}

/** The quick ranges, each a link to the same page with that range and the `keep` params. */
function Presets({
  choice,
  action,
  keep,
  label,
}: {
  choice: RangeChoice;
  action: string;
  keep: Record<string, string>;
  label: string;
}) {
  if (choice.presets.length === 0) return null;
  return (
    <div role="group" aria-label={label} className="mb-2 flex flex-wrap gap-2">
      {choice.presets.map((p, i) => {
        const on = p.from === choice.from && p.to === choice.to;
        return (
          <InPlaceLink
            // By its place: a running event's labels move on with the readings, and the focus stays.
            key={i}
            href={rangeHref(action, keep, p.from, p.to)}
            current={on}
            data-view-control="quick_range"
            className={`${CHIP} ${on ? "bg-plum text-paper" : "text-plum"}`}
          >
            {p.label}
          </InPlaceLink>
        );
      })}
    </div>
  );
}

export function RangeForm({
  choice,
  action,
  keep = {},
  said,
  copy,
}: {
  choice: RangeChoice;
  /** What a change of the range says (`Announce`), by default the range. */
  said?: { of: string; text: string };
  /** The page's path and the anchor to land on. */
  action: string;
  /** Other params the page keeps across a submit (the member list's sort). */
  keep?: Record<string, string>;
  copy: Dictionary;
}) {
  const c = copy.killsRange;
  return (
    <div>
      <Presets choice={choice} action={action} keep={keep} label={c.presets} />
      <QueryForm
        action={action}
        values={{ [RANGE_PARAMS.from]: choice.from, [RANGE_PARAMS.to]: choice.to }}
        className="grid grid-cols-2 items-end gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]"
      >
        {Object.entries(keep).map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
        {(["from", "to"] as const).map((side) => (
          <label key={side} className="min-w-0">
            <span className={`${LABEL} block`}>{c[side]}</span>
            <select
              name={RANGE_PARAMS[side]}
              defaultValue={choice[side]}
              className="drawn-field min-h-11 w-full min-w-0 pl-3 pr-8 text-base"
            >
              {choice.options.map((o) => (
                <option key={o.key} value={o.key}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        ))}
        <button
          type="submit"
          data-view-control="kills_by_time"
          className={buttonClass("primary", "col-span-full sm:col-span-1")}
        >
          {c.action}
          <SubmitDot />
        </button>
      </QueryForm>
      <Announce {...(said ?? { of: `${choice.from} ${choice.to}`, text: choice.span })} />
      {choice.soFar && <SoFarLine text={choice.soFar} />}
      <p className="mt-2 text-sm tabular-nums">{choice.span}</p>
      <AsOf text={choice.tracker ?? null} />
      {choice.notes.map((n) => (
        <p key={n.text} className="mt-2 border-l-2 border-seal pl-3 text-sm">
          {n.text}{" "}
          {n.link && (
            <InPlaceLink
              href={rangeHref(action, keep, n.link.from, n.link.to)}
              className="text-link inline-flex min-h-11 items-center font-medium"
            >
              {n.link.label}
            </InPlaceLink>
          )}
        </p>
      ))}
    </div>
  );
}

/** The range's figures above its list: label over a compact number, side by side. */
export function Figures({ items }: { items: readonly (readonly [string, number | null])[] }) {
  return (
    <dl className="my-3 flex flex-wrap gap-x-6 gap-y-1">
      {items.map(([label, n]) => (
        <div key={label}>
          <dt className={LABEL}>{label}</dt>
          <dd className="text-xl font-medium tabular-nums">
            <Num n={n} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** How many members are not counted and why; with several windows there can be other reasons (D15), so it
 * gives none. */
export const notCountedText = (n: number, several: boolean, copy: Dictionary) =>
  several ? `${copy.killsRange.left} (${n})` : fill(copy.killsRange.notCounted, { n });

/** Muted lines under the totals: how many members are not counted, and, for a range other than Start to
 * End, that its kills count every fight in it (not with several windows, where the gap does not count).
 * `noReason`: on D173's figures an unknown value also leaves a member out, so the count gives no reason. */
export function RangeNotes({
  unpaired,
  isDefault,
  several = false,
  noReason = false,
  copy,
}: {
  unpaired: number;
  isDefault: boolean;
  several?: boolean | undefined;
  noReason?: boolean;
  copy: Dictionary;
}) {
  const text = notCountedText(unpaired, several || noReason, copy);
  return (
    <>
      {unpaired > 0 && <p className="text-sm text-ink/70">{text}</p>}
      {!isDefault && !several && (
        <p className="mt-1 text-sm text-ink/70">{copy.killsRange.allFights}</p>
      )}
    </>
  );
}

/** The server list's pages: in place, and the last page's Next stays a link so it keeps the focus. */
export function RangePager({
  page,
  pages,
  href,
  copy,
}: {
  page: number;
  pages: number;
  href: (n: number) => string;
  copy: Dictionary;
}) {
  const c = copy.killsRange;
  if (pages < 2) return null;
  const step = (disabled: boolean) =>
    `inline-flex min-h-11 min-w-11 items-center px-2 ${disabled ? "text-ink/70" : "text-link"}`;
  return (
    <nav className="mt-2 flex items-center justify-between gap-2 text-sm">
      <InPlaceLink
        href={href(Math.max(1, page - 1))}
        disabled={page === 1}
        className={step(page === 1)}
      >
        <span aria-hidden="true">‹&nbsp;</span>
        {c.previous}
      </InPlaceLink>
      <span className="tabular-nums">{fill(c.page, { page, pages })}</span>
      <InPlaceLink
        href={href(Math.min(pages, page + 1))}
        disabled={page === pages}
        className={step(page === pages)}
      >
        {c.next}
        <span aria-hidden="true">&nbsp;›</span>
      </InPlaceLink>
    </nav>
  );
}
