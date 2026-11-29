"use client";

// A link to a section of the same page that has filters (issue 939). Next's Link, not a plain `#` link: the
// browser keeps no page for that entry, so Back to it changed the address and left the figures (UX review).
// Link only scrolls. A plain link also makes Tab go on from the section, so this moves the focus there.
// Without JavaScript it is a plain link.
import Link from "next/link";
import type { ReactNode } from "react";

export function JumpLink({
  id,
  className,
  children,
}: {
  /** The section's or its heading's id. */
  id: string;
  className: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={`#${id}`}
      prefetch={false}
      className={className}
      onClick={(event) => {
        const target = document.getElementById(id);
        // A click that opens another tab leaves this one alone.
        if (!target || event.metaKey || event.ctrlKey || event.shiftKey) return;
        target.tabIndex = -1;
        target.focus({ preventScroll: true });
      }}
    >
      {children}
    </Link>
  );
}
