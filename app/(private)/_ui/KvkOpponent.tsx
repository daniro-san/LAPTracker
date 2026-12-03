// The Opponent card (issue 1030), rendered on the server, on a KvK plan and on Home from the day before a KvK
// until its End (issue 1186), where its heading names the KvK's day (`on`): the server saved
// on /admin, its top alliances' might from the ranks-board read, our own might with its tracker time (the shared
// "as of" line, issue 1034; a board row has none), and earlier battle results against that server. Neutral words, both sides alike (D75). With an
// opponent set, its coming on screen counts as `ws_opponent_card_viewed` (issue 1064).
import { AsOf } from "@/app/_ui/AsOf";
import { dateWords } from "@/lib/date-words";
import { deskAsOf, deskTimeWords } from "@/lib/private/as-of";
import type { WorkspaceDictionary, WorkspaceLanguage } from "@/lib/private/dictionary";
import { compact } from "@/lib/private/insights-format";
import type { OpponentView } from "@/lib/private/kvk-opponent";
import { asOfText } from "@/lib/tracker-time";
import { fill } from "@/lib/words";

import { Seen } from "./Seen";

export function KvkOpponent(props: {
  view: OpponentView | null;
  /** The KvK's time, named in the heading (Home); omitted on the KvK plan, which names its day itself. */
  on?: Date;
  t: WorkspaceDictionary;
  language: WorkspaceLanguage;
  serverZone: string;
}) {
  const { view, t, language } = props;
  const words = dateWords(language, props.serverZone);
  const might = (n: number) => compact(n, language);
  return (
    <section aria-labelledby="kvk-opponent" className="drawn-card mt-4 px-4 py-3 first:mt-0">
      <h2 id="kvk-opponent" className="font-subhead text-display-sm">
        {props.on ? fill(t["kvkOpp.headOn"], { day: words.day(props.on) }) : t["kvkOpp.head"]}
      </h2>
      {!view ? (
        <p className="mt-1 text-body-sm">{t["kvkOpp.none"]}</p>
      ) : (
        <>
          <Seen target="kvk-opponent" event="ws_opponent_card_viewed" properties={{}} />
          <p className="mt-1 font-semibold">{fill(t["kvkOpp.server"], { server: view.server })}</p>
          {view.board ? (
            <>
              <p className="mt-2 text-body-sm">{t["kvkOpp.board"]}</p>
              <ul className="mt-1">
                {view.board.top.map((a) => (
                  <li key={a.tag} className="flex justify-between gap-3 border-t border-rule py-1">
                    <span translate="no" className="min-w-0 truncate">{`[${a.tag}]`}</span>
                    <span className="shrink-0 tabular-nums">{might(a.power)}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="mt-2 text-body-sm">{t["kvkOpp.boardNone"]}</p>
          )}
          <p className="mt-2 border-t border-rule pt-2">
            {view.ours
              ? fill(t["kvkOpp.ours"], { might: might(view.ours.power) })
              : t["kvkOpp.oursNone"]}
            <AsOf
              text={asOfText(
                { at: view.ours?.at },
                deskTimeWords(language, props.serverZone),
                deskAsOf(t),
              )}
            />
          </p>
          {view.results.map((r) => (
            <p key={r.eventAt.toISOString()} className="mt-1 text-body-sm">
              {fill(t["kvkOpp.result"], {
                day: words.day(r.eventAt),
                result: t[r.result === "won" ? "kvkOpp.won" : "kvkOpp.lost"],
              })}
            </p>
          ))}
          <p className="mt-2 text-body-sm text-ink/75">{t["kvkOpp.note"]}</p>
        </>
      )}
    </section>
  );
}
