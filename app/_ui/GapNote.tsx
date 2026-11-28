// Beside figures whose change leaves out what happened between an event's windows (D160): two totals and a
// change that is not their difference read as a mistake without it.
import type { Dictionary } from "@/lib/copy";

export function GapNote({ show, copy }: { show: boolean; copy: Dictionary }) {
  return show && <p className="my-2 text-body-sm text-ink/70">{copy.ledger.skipsGap}</p>;
}
