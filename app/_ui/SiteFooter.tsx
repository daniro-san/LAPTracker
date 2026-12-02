// Page footer: the ledger's byline on the right and one corner ornament at the bottom left, out of the
// content's way (DESIGN.md ornament budget): the yarn ball by default, the Granny Doctor on the error
// and player pages. Under the byline, the disclaimer as one short line with the full text behind a
// "More" disclosure (UX review N9), then the live version (D59), inlined at build time by next.config.ts.
import { analyticsKey } from "@/lib/analytics/events";
import { GrannyStanding } from "@/lib/brand/components/Mascot";
import { YarnCorner } from "@/lib/brand/components/YarnCorner";
import type { Dictionary } from "@/lib/copy";

import { AnalyticsChoices } from "./AnalyticsChoices";
import { frameWidth } from "./page-frame";

export function SiteFooter({
  ornament = "yarn",
  copy,
  choices = true,
  wide = false,
}: {
  ornament?: "yarn" | "granny";
  copy: Dictionary;
  /** "Cookie settings" (D115); false on /admin, which never asks the question. */
  choices?: boolean;
  /** As the page's frame (`page-frame.ts`, issue 905). */
  wide?: boolean;
}) {
  return (
    <footer
      className={`relative mx-auto mt-8 ${frameWidth(wide)} px-4 text-plum sm:px-6 ${ornament === "granny" ? "min-h-36 pb-28 sm:pb-0" : "min-h-28 pb-20 sm:pb-0"}`}
    >
      <hr className="drawn-rule mb-4 text-plum/40" />
      <p className="text-right text-body-sm text-ink/70">
        {copy.site.ledger} · {copy.site.byline}
      </p>
      {/* D131: the way in to an alliance's Officers' Desk or members' board. */}
      <p className="text-right text-body-sm">
        <a href="/w" className="inline-flex min-h-11 items-center underline underline-offset-2">
          {copy.site.signInFooter}
        </a>
      </p>
      <p className="mt-1 ml-auto max-w-[60ch] text-right text-xs text-ink/70">
        {copy.site.disclaimerShort}
      </p>
      <details className="ml-auto max-w-[60ch] text-right text-xs text-ink/70">
        <summary className="text-button ml-auto flex min-h-11 w-fit min-w-11 items-center justify-end underline underline-offset-2">
          {copy.site.disclaimerMore}
        </summary>
        <p>{copy.site.disclaimer}</p>
      </details>
      {/* Only where the analytics question exists: production with POSTHOG_KEY (D77, D115). */}
      {choices && analyticsKey(process.env) && <AnalyticsChoices label={copy.consent.choices} />}
      <p className="mt-1 text-right text-xs text-ink/70 tabular-nums">
        {process.env.BUILD_VERSION}
      </p>
      {ornament === "granny" ? (
        <GrannyStanding className="absolute bottom-2 left-2 w-20" />
      ) : (
        <YarnCorner className="absolute bottom-2 left-0" />
      )}
    </footer>
  );
}
