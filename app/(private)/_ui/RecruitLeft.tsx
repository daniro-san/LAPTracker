// Members → Recruit check, recently left (issue 1033): who left an alliance we read and is not seen in one since,
// newest leave first, one card each. Words state what the data proves: "not seen in any alliance we read",
// never "free" or "available"; a value not known says so, never 0; a 0 says it is not absence. Each name opens
// the recruit check for that player. No colour, order or word ranks or judges anyone (D75).
import { dateWords } from "@/lib/date-words";
import type { WorkspaceDictionary } from "@/lib/private/dictionary";
import { compact, signed } from "@/lib/private/insights-format";
import type { LeftList, LeftRow } from "@/lib/private/recruit-left";
import { LEFT_DAYS } from "@/lib/queries/recently-left";
import { fill } from "@/lib/words";

import { allianceText } from "./RecruitEvents";

type Format = { t: WorkspaceDictionary; language: string; zone: string };

const MUTED = "text-body-sm text-ink/70";

function KillsLine({ row, date, t, language }: Format & { row: LeftRow; date: string }) {
  if (row.why === "not_seen") return <p>{fill(t["recruit.left.kvkNotSeen"], { date })}</p>;
  if (row.kills === null) {
    const why = t[`recruit.why.${row.why ?? "not_ready"}`];
    return <p>{fill(t["recruit.left.kvkUnknown"], { date, why })}</p>;
  }
  return (
    <>
      <p className="tabular-nums">
        {fill(t["recruit.left.kvk"], { date, kills: signed(row.kills, language) })}
      </p>
      {row.kills === 0 && <p className={MUTED}>{t["recruit.recent.zeroRow"]}</p>}
    </>
  );
}

function LeftCard({
  row,
  slug,
  list,
  f,
}: {
  row: LeftRow;
  slug: string;
  list: LeftList;
  f: Format;
}) {
  const { t, language } = f;
  const d = dateWords(language, f.zone);
  const time = (at: Date | null) => (at ? d.at(at) : t["lastKvk.unknown"]);
  return (
    <li className="border-t border-rule py-3">
      <a
        href={`/w/${slug}/recruit?q=${row.uid}`}
        className="inline-flex min-h-11 items-center break-words font-semibold underline underline-offset-4"
      >
        <bdi>{row.name || fill(t["recruit.unnamed"], { uid: row.uid })}</bdi>
      </a>
      <p>
        {fill(t["recruit.left.from"], {
          tag: allianceText(row.left, t),
          was: time(row.lastListedAt),
          now: time(row.notListedAt),
        })}
      </p>
      <p className="tabular-nums">
        {row.might === null
          ? t["recruit.left.mightUnknown"]
          : fill(t["recruit.left.might"], { might: compact(row.might, language) })}
      </p>
      {list.kvk && <KillsLine row={row} date={d.dayMonth(list.kvk.at)} {...f} />}
    </li>
  );
}

export function RecruitLeft({ list, slug, f }: { list: LeftList; slug: string; f: Format }) {
  const { t } = f;
  const d = dateWords(f.language, f.zone);
  return (
    <section className="mt-6" aria-labelledby="recruit-left">
      <h2 id="recruit-left" className="font-semibold">
        {t["recruit.left"]}
      </h2>
      <p className="mt-1">{fill(t["recruit.left.lead"], { days: LEFT_DAYS })}</p>
      {list.checkedTo && (
        <p className={MUTED}>{fill(t["recruit.left.checked"], { time: d.at(list.checkedTo) })}</p>
      )}
      {list.rows.length === 0 ? (
        <p className="mt-2">{fill(t["recruit.left.none"], { days: LEFT_DAYS })}</p>
      ) : (
        <ul className="mt-2">
          {list.rows.map((row) => (
            <LeftCard key={row.uid} row={row} slug={slug} list={list} f={f} />
          ))}
        </ul>
      )}
    </section>
  );
}
