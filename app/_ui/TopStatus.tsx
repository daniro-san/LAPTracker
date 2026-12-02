// The event page's status strip: the last-update chip (not while live) and the capture window. The links to
// the page's sections are above it (ResultLinks, issue 939). `LedgerMargin`: the strip, the legend and "Jump
// to my alliance" as the ledger spread's margin column (D122, issue 905).
import { MarginNote } from "@/lib/brand/components/layout/MarginNote";
import type { Dictionary } from "@/lib/copy";
import type { getEventDetail } from "@/lib/queries";

import { endShown } from "./end-time";
import type { ComparisonRow } from "./event-rows";
import type { Clock } from "./format";
import { fresh } from "./LedgerRow";
import { MyAllianceJump } from "./MyAlliance";
import { CaptureWindow, Legend, StatusChips, worstOf } from "./Status";

type Detail = NonNullable<Awaited<ReturnType<typeof getEventDetail>>>;

type StatusProps = {
  detail: Detail;
  worst: string[];
  /** The event is running: no "Last updated" chip, and the End shows when it is due. */
  live: boolean;
  /** The page's time: a run left running past RUN_STALE_AFTER_MS reads as failed. */
  now: Date;
  clock: Clock;
  copy: Dictionary;
};

const [STATUS_HEAD, LEGEND_HEAD] = ["ledger-status", "ledger-legend"];
/** The heads of the ledger's margin notes; the sticky margin is named by them (`Spread`'s `marginLabelledBy`). */
export const LEDGER_MARGIN_HEADS = `${STATUS_HEAD} ${LEGEND_HEAD}`;

/** The status strip and the capture window (UX review S1, S3). */
export function TopStatus({ detail, worst, live, now, clock, copy }: StatusProps) {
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

/** The ledger spread's margin column (D122, issue 905; read beside the ledger from 1024): the status (with each row's worst freshness), the legend (with the member-change
 * mark and its split when a row has them) and the jump to the viewer's alliance. On a phone the three read as
 * before, above the ledger. */
export function LedgerMargin({
  rows,
  ...status
}: Omit<StatusProps, "worst"> & { rows: ComparisonRow[] }) {
  const marks = rows.flatMap((r) => r.metrics);
  return (
    <>
      <MarginNote bare id={STATUS_HEAD} title={status.copy.status.label}>
        <TopStatus {...status} worst={rows.map((r) => worstOf(fresh(r.before), fresh(r.after)))} />
      </MarginNote>
      <MarginNote bare id={LEGEND_HEAD} title={status.copy.legend.label}>
        <Legend
          memberMark={marks.some((m) => m.memberMark || m.split)}
          split={marks.some((m) => m.split)}
          inMargin
          copy={status.copy}
        />
      </MarginNote>
      <MyAllianceJump tags={Object.fromEntries(rows.map((r) => [r.unionId, r.tag]))} />
    </>
  );
}
