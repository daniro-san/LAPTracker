// Members → Recruit check, recent events (issue 974): the headline counts, then one card per event, newest
// first, with each figure's tracker times. Words state what the data proves: "seen" is a listing, 0 is no rise
// between Start and End (said on that card), an unknown is "not known" with its reason, might is not activity.
// No colour, order or word ranks or judges the player (D75). The tracker times are the shared "as of" line (issue 1034).
import { AsOf } from "@/app/_ui/AsOf";
import { dateWords } from "@/lib/date-words";
import type { WorkspaceDictionary } from "@/lib/private/dictionary";
import { signed } from "@/lib/private/insights-format";
import { trackerLine } from "@/lib/private/last-kvks";
import type { RecentEvent, RecentEvents, RecruitAlliance } from "@/lib/private/recruit-events";
import { isGeneratedName } from "@/lib/schedule";
import { fill } from "@/lib/words";

type Format = { t: WorkspaceDictionary; language: string; zone: string };

export const allianceText = (a: RecruitAlliance, t: WorkspaceDictionary) =>
  a.tag ?? fill(t["recruit.allianceId"], { id: a.unionId });

const MUTED = "text-body-sm text-ink/70";

function Figures({ e, f }: { e: RecentEvent; f: Format }) {
  const { t, language } = f;
  const kills =
    e.kills !== null
      ? fill(t["recruit.recent.kills"], { kills: signed(e.kills, language) })
      : fill(t["recruit.recent.killsUnknown"], { why: t[`recruit.why.${e.why ?? "not_ready"}`] });
  const might = e.might !== null ? signed(e.might, language) : t["lastKvk.unknown"];
  return (
    <>
      <p className="tabular-nums">{kills}</p>
      {e.kills === 0 && <p className={MUTED}>{t["recruit.recent.zeroRow"]}</p>}
      <p className="tabular-nums">{fill(t["debrief.last.might"], { change: might })}</p>
      {e.turnout && e.alliance && (
        <p className="tabular-nums">
          {fill(t["recruit.recent.turnout"], {
            tag: allianceText(e.alliance, t),
            n: e.turnout.gainers,
            m: e.turnout.counted,
          })}
        </p>
      )}
      <AsOf text={trackerLine(e.tracker, t, language, f.zone)} />
    </>
  );
}

function EventCard({ e, f }: { e: RecentEvent; f: Format }) {
  const { t } = f;
  const d = dateWords(f.language, f.zone);
  return (
    <li className="border-t border-rule py-3">
      <a
        href={`/events/${e.id}`}
        className="inline-flex min-h-11 items-center break-words font-semibold underline underline-offset-4"
      >
        {/* The event by its title (D49); by its date alone while it keeps its generated name. */}
        {isGeneratedName(e.name) ? d.day(e.at) : `${e.name} · ${d.day(e.at)}`}
      </a>
      {e.seen ? (
        <>
          {e.alliance && (
            <p>
              {e.startAlliance
                ? fill(t["recruit.recent.inMoved"], {
                    tag: allianceText(e.alliance, t),
                    start: allianceText(e.startAlliance, t),
                  })
                : fill(t["recruit.recent.in"], { tag: allianceText(e.alliance, t) })}
            </p>
          )}
          <Figures e={e} f={f} />
        </>
      ) : (
        <p className={MUTED}>{t["recruit.recent.notSeenRow"]}</p>
      )}
    </li>
  );
}

export function RecruitEvents({
  recent,
  uid,
  playerPage,
  f,
}: {
  recent: RecentEvents;
  uid: number;
  playerPage: boolean;
  f: Format;
}) {
  const { t } = f;
  const n = recent.events.length;
  if (n === 0) return null;
  return (
    <section className="mt-4" aria-labelledby="recruit-recent">
      <h3 id="recruit-recent" className="font-semibold">
        {t["recruit.recent"]}
      </h3>
      <p>
        {recent.seen === 0
          ? fill(t["recruit.recent.notSeen"], { n })
          : fill(t["recruit.recent.seen"], { seen: recent.seen, n })}
      </p>
      {recent.seen > 0 && (
        <p>
          {recent.paused
            ? t["recruit.recent.paused"]
            : recent.known === 0
              ? t["recruit.recent.noneKnown"]
              : fill(t["recruit.recent.gained"], { gained: recent.gained, known: recent.known })}
        </p>
      )}
      {recent.seen > 0 && <p className={MUTED}>{t["recruit.recent.might"]}</p>}
      <ul className="mt-2">
        {recent.events.map((e) => (
          <EventCard key={e.id} e={e} f={f} />
        ))}
      </ul>
      {playerPage && (
        <a
          href={`/players/${uid}`}
          className="inline-flex min-h-11 items-center underline underline-offset-4"
        >
          {t["recruit.playerPage"]}
        </a>
      )}
    </section>
  );
}
