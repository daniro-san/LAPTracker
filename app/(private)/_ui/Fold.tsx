// The desk's one fold (issue 489, #975): a native <details>, closed at first and never opened by React, so it
// works with JavaScript off, find in page and a link to something inside it open it, and what it holds stays
// mounted while closed. Its summary is at least 44 px and says what is inside; the ▾ turns when its own fold
// is open (a fold inside another keeps its own, issue 909) and is hidden from screen readers. `FirstThenFold`
// (#975) is the same fold under a long list's first rows, and `TodayThenEarlier` (#911) under the week's today
// and later.
import type { ReactNode } from "react";

import type { WorkspaceDictionary } from "@/lib/private/dictionary";
import { fill } from "@/lib/words";

const SUMMARY =
  "text-button flex min-h-11 cursor-pointer list-none items-center font-semibold text-plum [&::-webkit-details-marker]:hidden";

/** A fold: its summary line, a ▾ that turns when open, and what it hides. */
export function Fold(props: {
  summary: ReactNode;
  className?: string;
  /** For a fold that code opens (a failed save) and a link into it. */
  id?: string;
  /** The id of the summary's name, when the fold is a named group (a post's settings). */
  labelledBy?: string;
  /** A summary of several lines: it takes the row, so every ▾ lines up at the end. */
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <details
      id={props.id}
      aria-labelledby={props.labelledBy}
      className={`group/fold border-t border-rule ${props.className ?? ""}`}
    >
      <summary className={SUMMARY}>
        <span className={props.wide ? "min-w-0 flex-1" : "min-w-0"}>{props.summary}</span>
        <span
          aria-hidden="true"
          className="ml-1 transition-transform [details[open]>summary>&]:rotate-180"
        >
          ▾
        </span>
      </summary>
      {props.children}
    </details>
  );
}

/** A long list's first `first` rows, then the rest, in the same order, in a fold whose summary says "Show all
 * (n)" with n every row, and "Show less" while open. A list of `first` rows or fewer shows whole. */
export function FirstThenFold(props: {
  rows: ReactNode[];
  first: number;
  /** The list's own classes, on both parts. */
  className?: string;
  t: WorkspaceDictionary;
}) {
  const { rows, first, className, t } = props;
  const rest = rows.slice(first);
  return (
    <>
      <ul className={className}>{rows.slice(0, first)}</ul>
      {rest.length > 0 && (
        <Fold
          summary={
            <>
              <span className="group-open/fold:hidden">
                {fill(t["fold.showAll"], { n: rows.length })}
              </span>
              <span className="hidden group-open/fold:inline">{t["fold.showLess"]}</span>
            </>
          }
        >
          <ul className={className}>{rest}</ul>
        </Fold>
      )}
    </>
  );
}

/** Today first (issue 911): the week's rows of today and later, then its earlier rows, in the same order, in a
 * closed fold "Earlier this week (n)". When nothing is today or later, `none` says so above the fold. */
export function TodayThenEarlier(props: {
  ahead: ReactNode[];
  earlier: ReactNode[];
  /** "Earlier this week (n)", filled. */
  summary: string;
  none?: ReactNode;
  /** The list's element and classes, on both parts. */
  list?: "ul" | "ol";
  className?: string;
}) {
  const { ahead, earlier, className } = props;
  const List = props.list ?? "ul";
  return (
    <>
      {ahead.length > 0 ? <List className={className}>{ahead}</List> : props.none}
      {earlier.length > 0 && (
        <Fold summary={props.summary} className="mt-4">
          <List className={className}>{earlier}</List>
        </Fold>
      )}
    </>
  );
}
