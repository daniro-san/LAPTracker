// "← Previous · Page 2 of 4 · Next →": links, so it works without script and can be shared (/alliances,
// /events).
import Link from "next/link";

import type { Dictionary } from "@/lib/copy";
import { fill } from "@/lib/words";

const PAGER = "inline-flex min-h-11 items-center px-3 text-sm font-medium text-plum";

export function Pager({
  page,
  pages,
  to,
  label,
  copy,
}: {
  page: number;
  pages: number;
  /** The address of page `n`. */
  to: (n: number) => string;
  /** The navigation's accessible name. */
  label: string;
  copy: Dictionary;
}) {
  if (pages <= 1) return null;
  return (
    <nav aria-label={label} className="mt-2 flex items-center justify-between gap-2">
      {page > 1 ? (
        <Link href={to(page - 1)} className={`drawn-frame-soft tint-button ${PAGER}`}>
          <span aria-hidden="true">←&nbsp;</span>
          {copy.alliances.previous}
        </Link>
      ) : (
        <span />
      )}
      <span className="text-sm tabular-nums text-ink/70">
        {fill(copy.alliances.page, { page, pages })}
      </span>
      {page < pages ? (
        <Link href={to(page + 1)} className={`drawn-frame-soft tint-button ${PAGER}`}>
          {copy.alliances.next}
          <span aria-hidden="true">&nbsp;→</span>
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
