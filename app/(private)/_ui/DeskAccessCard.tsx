// Alliance settings' "Who can open the desk" (issue 621's list, D180): each person by name with their seat,
// Officer or Read-only, and the end of an allowlist entry. Read-only for everyone who sees it; the site's
// owner removes or blocks an entry on /admin (issue 1004).
import { Tag } from "@/lib/brand/components/Tag";
import type { DeskPerson } from "@/lib/private/desk-access";
import type { WorkspaceDictionary, WorkspaceLanguage } from "@/lib/private/dictionary";
import { fill } from "@/lib/words";

import { deletionDate } from "./Frame";

export function DeskAccessCard(props: {
  people: DeskPerson[];
  t: WorkspaceDictionary;
  language: WorkspaceLanguage;
}) {
  const { t } = props;
  return (
    <section aria-labelledby="desk-access" className="drawn-card mt-6 max-w-2xl px-4 py-3">
      <h2 id="desk-access" className="font-subhead text-display-sm">
        {t["access.head"]}
      </h2>
      <p className="mt-1 text-body-sm text-ink/80">{t["access.lead"]}</p>
      <ul className="mt-2 grid gap-2">
        {props.people.map((p, i) => (
          <li key={i} className="flex flex-wrap items-baseline gap-x-3">
            <bdi translate="no" className="font-semibold">
              {p.name ?? "—"}
            </bdi>
            <Tag tone={p.officer ? "neutral" : "progress"}>
              {t[p.officer ? "access.officer" : "access.readOnly"]}
            </Tag>
            {p.until && (
              <span className="text-body-sm text-ink/75">
                {fill(t["access.until"], { date: deletionDate(p.until, props.language) })}
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
