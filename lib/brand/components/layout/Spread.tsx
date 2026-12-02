// The ledger spread (DESIGN.md "Layout system", D122): from 1024 the page's main column (2/3) and its margin
// column (1/3) on the right, divided by a 2 px ink rule; one column below. The HTML order is the phone order
// (`marginFirst` puts the margin first there, as the alliance figures before the member list); grid areas
// put the margin on the right at every width that has one, so it is never on the left. `even` makes two
// equal columns from 768 for a pair of blocks of the same weight. The rule runs the full height of the
// spread; with `stickyMargin` only the notes inside it stick, in a `MarginPane` that fits the window and
// scrolls on its own, so a note that grows ("Show more") never makes the page longer than its main column
// (issue 412 UX pass). `marginLabelledBy` names that pane by its notes' heads. `wideMain` (the public ledger,
// issue 905): the main column holds a table of five columns that 2/3 of 1024 cannot hold without wrapping its
// names, so the spread starts at 1280 with a 16rem margin column for a few short notes; one column below 1280.
// Not with `stickyMargin`. With `wideMain`, `beside` is read in the margin column under its notes, beside the
// main column's end, and `after` continues the main column under both; a phone reads main, beside, after (the
// ledger's KvK matchup, issue 1172). The grid's middle row takes the free height, so `beside` starts right under
// the notes and the main column has no gap.
import type { ReactNode } from "react";

import { MarginPane } from "./MarginPane";

export function Spread({
  main,
  margin,
  marginFirst = false,
  stickyMargin = false,
  even = false,
  wideMain = false,
  beside,
  after,
  marginLabelledBy,
}: {
  main: ReactNode;
  margin: ReactNode;
  marginFirst?: boolean;
  stickyMargin?: boolean;
  even?: boolean;
  wideMain?: boolean;
  /** With `wideMain`: a block for the margin column, after `main` in the HTML. */
  beside?: ReactNode;
  /** With `wideMain`: the rest of the main column, after `beside` in the HTML. */
  after?: ReactNode;
  /** The ids of the margin notes' heads (a sticky margin that scrolls is a region they name). */
  marginLabelledBy?: string;
}) {
  const rule = "xl:border-l-2 xl:border-ink xl:pl-6";
  const [columns, mainArea, marginArea] = wideMain
    ? [
        "xl:grid-cols-[minmax(0,1fr)_16rem] xl:grid-rows-[auto_1fr_auto] xl:gap-x-6 xl:gap-y-0 xl:[grid-template-areas:'main_margin'_'main_beside'_'after_beside']",
        "xl:[grid-area:main]",
        `${rule} xl:[grid-area:margin]`,
      ]
    : [
        "lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:gap-6 lg:[grid-template-areas:'main_margin']",
        "lg:[grid-area:main]",
        "lg:border-l-2 lg:border-ink lg:pl-6 lg:[grid-area:margin]",
      ];
  const mainBox = <div className={`min-w-0 ${mainArea}`}>{main}</div>;
  const marginBox = (
    <div className={`min-w-0 ${marginArea}`}>
      {stickyMargin ? <MarginPane labelledBy={marginLabelledBy}>{margin}</MarginPane> : margin}
    </div>
  );
  return (
    <div
      className={`grid grid-cols-[minmax(0,1fr)] gap-4 ${columns} ${even ? "md:grid-cols-2" : ""}`}
    >
      {marginFirst && marginBox}
      {mainBox}
      {wideMain && (
        <>
          {/* On a phone they join `main` with no gap, as one column read straight down. */}
          <div className={`-mt-4 min-w-0 xl:mt-0 ${rule} xl:[grid-area:beside]`}>{beside}</div>
          <div className="-mt-4 min-w-0 xl:mt-0 xl:[grid-area:after]">{after}</div>
        </>
      )}
      {!marginFirst && marginBox}
    </div>
  );
}
