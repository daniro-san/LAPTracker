// The Insights cards' shared parts (issue 489), server-rendered: the drawn card, its sub-heading, and its
// horizontal bars (D68: the label and the number in HTML beside every bar, token colours, nothing
// hover-only). A missing number is the NoData mark, never 0 (D75). A row with a set opens its names (issue
// 678). The pulse's weeks table, whose rows open their days, is PulseWeeks (InsightsSections.tsx).
import type { ReactNode } from "react";

import { Bar } from "@/app/_ui/charts/Bar";
import type { WorkspaceDictionary } from "@/lib/private/dictionary";
import type { InsightsLevels } from "@/lib/private/insights-days-words";
import type { BarRow } from "@/lib/private/insights-words";

import { Caret, SetRow } from "./InsightsSets";
import { withNoData } from "./NoData";

/** Where a chart's levels link: the Insights page's address and the levels it shows now. */
export interface LevelNav {
  base: string;
  levels: InsightsLevels;
}

export const PULSE_CARD = "insights-pulse";
export const FLOW_CARD = "insights-flow";
export const KVK_CARD = "insights-kvk";

export function Card({
  id,
  title,
  based,
  children,
}: {
  id: string;
  title: string;
  based: string[];
  children?: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="drawn-card mt-4 px-4 py-3 first:mt-0">
      <h2 id={id} className="font-subhead text-display-sm">
        {title}
      </h2>
      {based.map((line) => (
        <p key={line} className="text-body-sm text-ink/80">
          {line}
        </p>
      ))}
      {children}
    </section>
  );
}

/** A bar row's label and number on one line, the bar under them; a set's count is plum with its ▾. */
export function RowBody(props: {
  r: BarRow;
  noData: string;
  tone: "plum" | "ink";
  /** False where the fold's ▾ sits elsewhere (a flow week's, by its label). */
  caret?: boolean;
}) {
  const { r, noData, tone, caret = true } = props;
  return (
    <>
      <span className="flex flex-wrap items-baseline justify-between gap-x-3 text-body-sm">
        <span className="min-w-0">{r.label}</span>
        <span className="whitespace-nowrap tabular-nums">
          <span className={r.set ? "font-semibold text-plum" : undefined}>
            {withNoData(r.value, noData)}
          </span>
          {r.set && caret && <Caret />}
          {r.note && <span className="ml-2 font-normal text-ink/70">{r.note}</span>}
        </span>
      </span>
      <Bar
        axis="row"
        share={r.share}
        tone={tone === "plum" ? "bg-plum/60" : "bg-ink/45"}
        className="mt-1 h-2 w-full bg-ink/10"
      />
    </>
  );
}

/**
 * Horizontal bars: label and number on one line, the bar under them, a muted note after the number. A row
 * with no share draws no bar (D158). A row with a set opens its names under it (`slug` makes their links).
 */
export function Bars({
  rows,
  noData,
  tone = "plum",
  sets,
}: {
  rows: BarRow[];
  noData: string;
  tone?: "plum" | "ink";
  /** Where a row's set opens its names: the workspace's address and its words. */
  sets?: { slug: string; t: WorkspaceDictionary };
}) {
  return (
    <ul className="mt-1">
      {rows.map((r, i) => (
        <li
          key={i}
          className={`border-t border-rule ${r.set && sets ? "" : "py-1.5"} ${r.current ? "font-semibold" : ""}`}
        >
          {r.set && sets ? (
            <SetRow
              set={r.set}
              slug={sets.slug}
              t={sets.t}
              label={r.set.title}
              summary={<RowBody r={r} noData={noData} tone={tone} />}
            />
          ) : (
            <RowBody r={r} noData={noData} tone={tone} />
          )}
        </li>
      ))}
    </ul>
  );
}

export function Sub({ children }: { children: ReactNode }) {
  return <h3 className="mt-3 text-body-sm font-semibold">{children}</h3>;
}
