"use client";

// The first `top` items of a list and a "Show all (n)" button for the rest, as the event alliance page's member
// list does (app/_ui/MembersExplorer.tsx). The items are already in the page; nothing is fetched. Used by the
// compare page's members view (UX review S5) and the alliance page's member list (AllianceRoster, issue 904).
import { Children, useState, type ReactNode } from "react";

import { buttonClass } from "@/lib/brand/components/Button";
import { fill } from "@/lib/words";

import { useCopy } from "./LocaleProvider";

/** The "Show all (n)" button under a shortened list. */
export function ShowAllButton({ n, onClick }: { n: number; onClick: () => void }) {
  const copy = useCopy();
  return (
    <button
      type="button"
      className={`${buttonClass("secondary")} mt-3 w-full sm:w-auto`}
      onClick={onClick}
    >
      {fill(copy.members.showAll, { n: String(n) })}
    </button>
  );
}

export function ShowFirst({
  top,
  className,
  children,
}: {
  top: number;
  /** The list's own classes. */
  className?: string;
  children: ReactNode;
}) {
  const [all, setAll] = useState(false);
  const items = Children.toArray(children);
  const shown = all ? items : items.slice(0, top);
  return (
    <>
      <ul className={className}>{shown}</ul>
      {shown.length < items.length && (
        <ShowAllButton n={items.length} onClick={() => setAll(true)} />
      )}
    </>
  );
}
