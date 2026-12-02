// A slim notice above the page while the upstream does not answer (docs/decisions/D27). Renders nothing when
// all is well and when the status cannot be read; it has no controls, so there is nothing to dismiss.
import { DroppedStitch } from "@/lib/brand/components/StatusIcons";
import { upstreamStatusOf } from "@/lib/queries";

import { requestClock, requestCopy } from "./locale";
import { barWidth } from "./page-frame";
import { sharedUpstreamRows } from "./public-reads";

export async function UpstreamBanner() {
  // The rows are shared until the next run (D143); "down" is computed from them at this request's time.
  const rows = await sharedUpstreamRows().catch(() => undefined);
  if (rows === undefined) return null;
  const status = upstreamStatusOf(rows, new Date());
  if (!status.down) return null;
  const [clock, copy] = await Promise.all([requestClock(), requestCopy()]);
  // Only the time stays on one line: a whole sentence kept together runs off a 360 px screen in PT and FR.
  const [lead, tail = ""] = copy.upstream.lastFresh.split("{time}");
  return (
    <div
      role="status"
      data-upstream-banner
      className="border-b border-seal/40 bg-seal/10 pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)] text-ink"
    >
      <div className={`mx-auto flex ${barWidth} items-start gap-2 px-4 py-2 text-body-sm sm:px-6`}>
        <span className="mt-0.5 text-seal">
          <DroppedStitch />
        </span>
        <p className="min-w-0">
          <strong className="font-semibold">{copy.upstream.title}.</strong> {copy.upstream.body}
          {status.lastFreshAt && (
            <>
              {` ${lead}`}
              <span className="whitespace-nowrap">{clock.at(status.lastFreshAt)}</span>
              {tail}
            </>
          )}
        </p>
      </div>
    </div>
  );
}
