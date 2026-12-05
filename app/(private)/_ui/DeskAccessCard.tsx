// Alliance settings' "Who can open the desk" (issue 621's list, D181): each person by name with their seat,
// Officer or Read-only, and the end of an allowlist entry. Every officer and read-only seat sees it; only the
// R5 (`removal`) gets Remove on a running entry other than their own (issue 621, D181 amendment 2026-12-05).
// The site's owner removes or blocks an entry on /admin (issue 1004).
import type { DeskPerson } from "@/lib/private/desk-access";
import type { WorkspaceDictionary, WorkspaceLanguage } from "@/lib/private/dictionary";
import { fill } from "@/lib/words";

import { DeskAccessList } from "./DeskAccessList";
import { deletionDate } from "./Frame";

export function DeskAccessCard(props: {
  people: DeskPerson[];
  t: WorkspaceDictionary;
  language: WorkspaceLanguage;
  /** The R5's own desk: the workspace's slug and the R5's own workspace user; null for everyone else. */
  removal: { slug: string; self: number } | null;
  /** The roster's R5 by a link nobody else approved: the line says how to get it confirmed. */
  unconfirmed: boolean;
}) {
  const { t, removal } = props;
  const rows = props.people.map((p) => ({
    id: p.id,
    name: p.name,
    officer: p.officer,
    until: p.until && fill(t["access.until"], { date: deletionDate(p.until, props.language) }),
    removable: removal !== null && p.entry && p.id !== removal.self,
  }));
  return (
    <section aria-labelledby="desk-access" className="drawn-card mt-6 max-w-2xl px-4 py-3">
      <h2 id="desk-access" className="font-subhead text-display-sm">
        {t["access.head"]}
      </h2>
      <p className="mt-1 text-body-sm text-ink/80">{t["access.lead"]}</p>
      <p className="mt-1 text-body-sm text-ink/80">
        {
          t[
            removal
              ? "access.leadR5"
              : props.unconfirmed
                ? "access.leadUnconfirmed"
                : "access.leadOthers"
          ]
        }
      </p>
      <DeskAccessList rows={rows} slug={removal?.slug ?? ""} t={t} />
    </section>
  );
}
