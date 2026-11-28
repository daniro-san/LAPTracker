// The warning over a ranking or a total that does not have each of the event's alliances (PR 945). It comes
// before the first name, names the missing ones without a reason (a reading can stop early for any of them)
// and says when the event's number of alliances is not known. `coverageOf` says which are missing.
import type { ReactNode } from "react";

import type { Dictionary } from "@/lib/copy";
import type { Coverage } from "@/lib/queries/coverage";
import { fill } from "@/lib/words";

/** The warning as text; null when nothing is missing. `tags`: by alliance; one without is its id. */
export function coverageText(
  coverage: Coverage | null,
  tags: ReadonlyMap<number, string>,
  copy: Dictionary,
): string | null {
  if (!coverage) return null;
  const { expected, covered, missing } = coverage;
  if (expected === null) return copy.ledger.coverageUnknown;
  if (missing.length === 0) return null;
  return fill(copy.ledger.coverage, {
    n: covered.length,
    total: expected,
    list: missing.map((id) => tags.get(id) ?? String(id)).join(", "),
  });
}

export function CoverageNote({
  coverage,
  tags,
  copy,
  children,
}: {
  coverage: Coverage | null;
  tags: ReadonlyMap<number, string>;
  copy: Dictionary;
  /** After the text: a way to figures of every alliance. */
  children?: ReactNode;
}) {
  const text = coverageText(coverage, tags, copy);
  return (
    text && (
      <div className="my-2 border-l-2 border-seal pl-3 text-sm">
        <p className="font-medium">{text}</p>
        {children}
      </div>
    )
  );
}
