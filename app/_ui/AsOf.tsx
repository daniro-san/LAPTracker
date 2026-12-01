// The "as of" line beside a figure (issue 1034), on public pages and the desk: the reading's own tracker time
// in small muted text on its own line, real text (never a tooltip), compact on a phone (no day when the view
// is about that day). The words come from `asOfText` (lib/tracker-time.ts), so every place says it the same
// way; nothing renders when the time is missing.
import type { Dictionary } from "@/lib/copy";
import type { AsOfLabels } from "@/lib/tracker-time";

/** The public pages' two wordings: "As of {time}" and "Tracker data: {from} to {to}". */
export const publicAsOf = (copy: Dictionary): AsOfLabels => ({
  at: copy.ledger.asOf,
  span: copy.killsRange.trackerSpan,
});

export function AsOf({ text, className = "" }: { text: string | null; className?: string }) {
  if (!text) return null;
  return <span className={`block text-xs tabular-nums text-ink/70 ${className}`}>{text}</span>;
}
