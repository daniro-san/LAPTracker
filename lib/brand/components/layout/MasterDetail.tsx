// List and detail (DESIGN.md "Layout system", D122): from 1024 the list (7/12) and the open item (5/12,
// sticky) side by side; below 1024 only the list, and the caller opens the same detail in its Sheet. The
// open item comes from the URL (`?m=`), read by the caller, which also marks the open row
// (`aria-current="true"`). With nothing open the pane says so in one muted line, never an empty frame. An
// open item's pane is the window's height (issue 909), less 8 px above and the page's bottom padding, and
// sticks to the window while the list scrolls. `margin` (issue 909) is read beside the list: first on a
// phone, and from 1024 at the top of the detail column, above the pane; the HTML order is the phone order.
// The pane may reach over what the page's frame puts under the page (`--page-foot`, the desk's Feedback footer,
// issue 1150): a negative bottom margin of that height, so at the very end of the page it keeps its sticky
// place and its title instead of being pushed up to the grid's end.
import type { ReactNode } from "react";

export function MasterDetail({
  list,
  detail,
  detailLabel,
  empty,
  margin,
}: {
  list: ReactNode;
  /** The open item's content, or null with nothing open. */
  detail: ReactNode | null;
  /** The pane's accessible name (the open member's name). */
  detailLabel?: string;
  /** The line shown with nothing open ("Pick a member to see their info."). */
  empty: string;
  /** A short note read beside the list (the Members thanks line), or nothing. */
  margin?: ReactNode;
}) {
  const m = margin !== undefined && margin !== null;
  return (
    <div
      className={`grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(20rem,5fr)] ${m ? "lg:grid-rows-[auto_1fr]" : ""}`}
    >
      {m && <div className="min-w-0 lg:col-start-2 lg:row-start-1">{margin}</div>}
      <div className={`min-w-0 ${m ? "lg:col-start-1 lg:row-span-2 lg:row-start-1" : ""}`}>
        {list}
      </div>
      <aside
        aria-label={detailLabel}
        className={`hidden min-w-0 lg:sticky lg:top-2 lg:mb-[calc(-1*var(--page-foot,0px))] lg:block lg:self-start ${m ? "lg:col-start-2 lg:row-start-2" : ""} ${detail ? "lg:h-[calc(100dvh-2.5rem)]" : ""}`}
      >
        {detail ?? <p className="py-4 text-body-sm text-ink/70">{empty}</p>}
      </aside>
    </div>
  );
}
