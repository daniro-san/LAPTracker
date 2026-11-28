// Kills by time's From / To picker (2026-11-28): a plain GET form of two selects over an event's readings
// (Start, each 15-minute sample, End), so it works without JavaScript and the URL is the link to share. Used
// by the event page's server-wide list (server) and the alliance page's member list (client); no hooks.
// `Figures` is the two views' one row of totals.
import { buttonClass } from "@/lib/brand/components/Button";
import type { Dictionary } from "@/lib/copy";
import { RANGE_PARAMS } from "@/lib/queries/kills-range-params";

import { Num } from "./Num";
import { LABEL } from "./StatTable";

/** The picker's readings, labelled, and the chosen range, as server props a client component can take. */
export interface RangeChoice {
  options: { key: string; label: string }[];
  from: string;
  to: string;
  /** `Start · 12:00 to 14:00 (server time)`. */
  span: string;
  /** Lines under the picker: a reading the alliance lacks (with the nearest one as a link), windows. */
  notes: { text: string; link?: { href: string; label: string } }[];
}

export function RangeForm({
  choice,
  action,
  keep = {},
  copy,
}: {
  choice: RangeChoice;
  /** The page's path and the anchor to land on. */
  action: string;
  /** Other params the page keeps across a submit (the member list's sort). */
  keep?: Record<string, string>;
  copy: Dictionary;
}) {
  const c = copy.killsRange;
  return (
    <div>
      <form
        method="get"
        action={action}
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
        <button type="submit" className={buttonClass("primary", "col-span-full sm:col-span-1")}>
          {c.action}
        </button>
      </form>
      <p className="mt-2 text-sm tabular-nums">{choice.span}</p>
      {choice.notes.map((n) => (
        <p key={n.text} className="mt-2 border-l-2 border-seal pl-3 text-sm">
          {n.text}{" "}
          {n.link && (
            <a
              href={n.link.href}
              className="text-link inline-flex min-h-11 items-center font-medium"
            >
              {n.link.label}
            </a>
          )}
        </p>
      ))}
    </div>
  );
}

/** The range's figures above its list: label over a compact number, side by side. */
export function Figures({ items }: { items: readonly (readonly [string, number])[] }) {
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
