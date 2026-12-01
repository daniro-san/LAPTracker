// "Asked for a role" on the desk's Caravans page (issue 1130, D179): the members who asked on their own
// page to be Coachman or VIP, oldest ask first, with the role and the day. Asking is not a promise (D75):
// officers seat people from a seat's picker, where those who can take it come up. Names only: never in
// replay (ph-no-capture).
import type { CalendarWords } from "@/lib/private/dictionary.calendar";

import type { SuggestedMember } from "./calendar-data";

export function CaravanAsks({ asks, t }: { asks: SuggestedMember[]; t: CalendarWords }) {
  return (
    <section aria-labelledby="caravan-asks" className="drawn-card mt-4 px-3 py-3">
      <h2 id="caravan-asks" className="font-subhead text-display-sm">
        {t["calendar.asks.head"]}
        {asks.length > 0 && ` (${asks.length})`}
      </h2>
      <p className="text-body-sm text-ink/75">{t["calendar.asks.lead"]}</p>
      {asks.length === 0 ? (
        <p className="mt-2 text-body-sm">{t["calendar.asks.none"]}</p>
      ) : (
        <ol className="ph-no-capture mt-2">
          {asks.map((a) => (
            <li key={a.uid} className="border-t border-rule py-2">
              <bdi translate="no" className="block font-semibold">
                {a.name}
              </bdi>
              <span className="block text-body-sm text-ink/75">{a.why}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
