// The event page's status strip: the last-update chip (not while live) and the capture window. The links to
// the page's sections are above it (ResultLinks, issue 939).
import type { Dictionary } from "@/lib/copy";
import type { getEventDetail } from "@/lib/queries";

import { endShown } from "./end-time";
import type { Clock } from "./format";
import { CaptureWindow, StatusChips } from "./Status";

type Detail = NonNullable<Awaited<ReturnType<typeof getEventDetail>>>;

/** The status strip and the capture window (UX review S1, S3). */
export function TopStatus({
  detail,
  worst,
  live,
  now,
  clock,
  copy,
}: {
  detail: Detail;
  worst: string[];
  /** The event is running: no "Last updated" chip, and the End shows when it is due. */
  live: boolean;
  /** The page's time: a run left running past RUN_STALE_AFTER_MS reads as failed. */
  now: Date;
  clock: Clock;
  copy: Dictionary;
}) {
  return (
    <>
      <StatusChips
        // The End's first run has a state and no figures yet.
        phases={[...detail.snapshots, ...(detail.endRun ? [detail.endRun] : [])]}
        stale={worst.filter((w) => w === "stale").length}
        failed={worst.filter((w) => w === "failed").length}
        live={live}
        now={now}
        clock={clock}
        copy={copy}
      />
      <CaptureWindow
        before={detail.snapshots.find((s) => s.phase === "before")}
        after={endShown(detail) ?? detail.endRun}
        endDue={live ? detail.afterAt : null}
        now={now}
        clock={clock}
        copy={copy}
      />
    </>
  );
}
