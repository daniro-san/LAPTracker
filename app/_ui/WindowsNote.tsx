// The one note beside an event's totals when it has several windows (D15, D160): always the same words.
// No hooks: server and client components use it.
import type { Dictionary } from "@/lib/copy";

export function WindowsNote({
  several,
  event,
  copy,
  className = "mb-2",
}: {
  /** The event has several windows; nothing shows with one. */
  several: boolean | undefined;
  /** The event it is about, where another one is beside it. */
  event?: string | undefined;
  copy: Dictionary;
  className?: string;
}) {
  if (!several) return null;
  return (
    <p className={`text-body-sm text-ink/70 ${className}`}>
      {event && `${event}: `}
      {copy.killsRange.windows}
    </p>
  );
}
