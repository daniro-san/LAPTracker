"use client";

// A member list's sort control (issue 904): one chip per figure, read without English; tap one to sort by it,
// tap it again to flip the order. The chip on says its direction with an arrow and, for a screen reader, in
// words. Shared by the event's Members list (MembersExplorer) and the alliance page's (AllianceRoster).
import { useCopy } from "./LocaleProvider";
import { CHIP } from "./MemberShow";

export interface SortOption<K extends string> {
  key: K;
  label: string;
  /** Starts lowest first (a name, A–Z); a figure starts highest first. */
  up?: boolean;
}

export function SortChips<K extends string>({
  sorts,
  sort,
  desc,
  onSort,
}: {
  sorts: readonly SortOption<K>[];
  sort: K;
  desc: boolean;
  onSort: (sort: K, desc: boolean) => void;
}) {
  const copy = useCopy();
  return (
    <div
      role="group"
      aria-label={copy.members.sort}
      className="-mx-4 -my-2 flex gap-2 overflow-x-auto px-4 py-2 sm:-mx-2 sm:flex-wrap sm:px-2"
    >
      {sorts.map((s) => {
        const on = sort === s.key;
        return (
          <button
            key={s.key}
            type="button"
            aria-pressed={on}
            className={`${CHIP} ${on ? "bg-plum text-paper" : "text-plum"}`}
            onClick={() => onSort(s.key, on ? !desc : !s.up)}
          >
            {s.label}
            {on && (
              <>
                <span aria-hidden="true">{desc ? "↓" : "↑"}</span>
                <span className="sr-only">
                  {desc ? copy.members.highFirst : copy.members.lowFirst}
                </span>
              </>
            )}
          </button>
        );
      })}
    </div>
  );
}
