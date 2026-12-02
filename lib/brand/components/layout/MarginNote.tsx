// A margin note (DESIGN.md "Layout components", D122): a block of the spread's margin column. From 1024 no
// frame: a ruled head (label type over a 2 px ink rule, an optional control at its right) and the body in
// hairline rows, 32 px above every head after the first. Below 1024, where there is no margin column, it
// wears the drawn card frame with the desk cards' padding, so a phone still sees cards. The head is 44 px tall
// only when it holds a control, so the 32 px above it is the whole gap (11at persona check). `bare` (the public
// pages, issue 905): below 1024 the body only, as the page showed it before the spread (no frame, no head, no
// hairlines), so a phone's first screen keeps its height; from 1024 the same ruled note.
import type { ReactNode } from "react";

export function MarginNote({
  id,
  title,
  action,
  bare = false,
  children,
}: {
  /** The head's id; the note is a section labelled by it. */
  id?: string;
  title: ReactNode;
  action?: ReactNode;
  bare?: boolean;
  children: ReactNode;
}) {
  const frame = bare ? "" : "margin-note px-4 py-3 lg:p-0 [&+&]:mt-4";
  const rows = bare
    ? "lg:[&>*+*]:border-t lg:[&>*+*]:border-rule"
    : "[&>*+*]:border-t [&>*+*]:border-rule";
  return (
    <section aria-labelledby={id} className={`${frame} lg:[&+&]:mt-8`}>
      <h2
        id={id}
        className={`mb-1 ${bare ? "hidden lg:flex" : "flex"} ${action ? "min-h-11" : ""} items-end justify-between gap-2 border-b border-rule pb-1 font-subhead text-display-sm lg:border-b-2 lg:border-ink lg:font-body lg:text-label lg:font-semibold lg:tracking-[0.04em] lg:uppercase`}
      >
        <span className="min-w-0">{title}</span>
        {action}
      </h2>
      <div className={rows}>{children}</div>
    </section>
  );
}
