"use client";

// A filter changed while the browser is offline (issue 939, UX review): the page stays, with a way to try
// again. Next would load the whole page instead, which Chromium shows as its error page. It only knows what
// the browser knows: asking the server before each change would add a round trip to every one. A connection
// that the browser still reports can fail all the same (D171).
import { buttonClass } from "@/lib/brand/components/Button";

import { useCopy } from "./LocaleProvider";

export function OfflineNotice({ retry }: { retry: () => void }) {
  const { errors } = useCopy();
  return (
    <span
      role="alert"
      className="fixed inset-x-0 bottom-0 z-20 flex flex-wrap items-center justify-center gap-3 border-t border-seal bg-paper px-4 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] text-sm font-medium text-ink"
    >
      {errors.unavailable.title}
      <button type="button" onClick={retry} className={buttonClass("secondary")}>
        {errors.server.retry}
      </button>
    </span>
  );
}
