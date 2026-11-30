// The desk's one fold (issue 489, #975): a native <details>, closed at first and never opened by React, so it
// works with JavaScript off, find in page and a link to something inside it open it, and what it holds stays
// mounted while closed. Its summary is at least 44 px and says what is inside; the ▾ turns when open and is
// hidden from screen readers.
import type { ReactNode } from "react";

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
      className={`group border-t border-rule ${props.className ?? ""}`}
    >
      <summary className={SUMMARY}>
        <span className={props.wide ? "min-w-0 flex-1" : "min-w-0"}>{props.summary}</span>
        <span aria-hidden="true" className="ml-1 transition-transform group-open:rotate-180">
          ▾
        </span>
      </summary>
      {props.children}
    </details>
  );
}
