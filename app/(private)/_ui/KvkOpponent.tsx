// The Opponent card (issue 1030), rendered on the server, on a KvK plan and on Home on KvK day: the server saved
// on /admin, its top alliances' might from the ranks-board read with that read's time, our own might with its
// read's time, and earlier battle results against that server. Neutral words, both sides alike (D75). With an
// opponent set, its coming on screen counts as `ws_opponent_card_viewed` (issue 1064).
import { dateWords } from "@/lib/date-words";
import type { WorkspaceDictionary, WorkspaceLanguage } from "@/lib/private/dictionary";
import { compact } from "@/lib/private/insights-format";
import type { OpponentView } from "@/lib/private/kvk-opponent";
import { fill } from "@/lib/words";

import { Seen } from "./Seen";

export function KvkOpponent(props: {
  view: OpponentView | null;
  t: WorkspaceDictionary;
  language: WorkspaceLanguage;
  serverZone: string;
}) {
  const { view, t, language } = props;
  const words = dateWords(language, props.serverZone);
  const at = (d: Date) => fill(t["time.server"], { time: words.at(d) });
  const might = (n: number) => compact(n, language);
  return (
    <section aria-labelledby="kvk-opponent" className="drawn-card mt-4 px-4 py-3 first:mt-0">
      <h2 id="kvk-opponent" className="font-subhead text-display-sm">
        {t["kvkOpp.head"]}
      </h2>
      {!view ? (
        <p className="mt-1 text-body-sm">{t["kvkOpp.none"]}</p>
      ) : (
        <>
          <Seen target="kvk-opponent" event="ws_opponent_card_viewed" properties={{}} />
          <p className="mt-1 font-semibold">{fill(t["kvkOpp.server"], { server: view.server })}</p>
          {view.board ? (
            <>
              <p className="mt-2 text-body-sm">
                {fill(t["kvkOpp.board"], { time: at(view.board.readAt) })}
              </p>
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
              ? fill(t["kvkOpp.ours"], { might: might(view.ours.power), time: at(view.ours.at) })
              : t["kvkOpp.oursNone"]}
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
