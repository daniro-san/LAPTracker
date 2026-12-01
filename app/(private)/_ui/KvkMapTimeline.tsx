// A member's timeline in their sheet on the desk KvK map: a row per reading with the kills and might
// changes, then their last known places (issue 972), each place or "Not seen" with its source and the data's
// own time, and its server. Every word comes from the server. It is asked for when the sheet opens, for that
// member only; the true-scale map asks for its chosen member's itself, for the trail, and shares it with the
// sheet (`useTimeline`, `SharedTimeline`, issue 1044). There a place with its time is a GhostPlace: a tap
// shows it on the map.
import { createContext, use, useEffect, useEffectEvent, useState } from "react";

import { GhostContext, GhostPlace } from "./GhostPlace";
import {
  askTimeline,
  whenDue,
  type TimelineAnswer,
  type TimelineData,
  type TimelineOf,
} from "./kvk-map-live";
import { mapUsed } from "./kvk-map-used";
import type { SceneWords } from "./KvkMapControls";

/** The steps, then the member's last known places, each with its source and time, and its server. */
export function TimelineTable({
  data,
  words,
}: {
  data: TimelineData;
  words: SceneWords["timeline"];
}) {
  const ghost = use(GhostContext);
  return (
    <>
      {data.rows.length > 0 && (
        <>
          <table className="mt-1 w-full text-body-sm tabular-nums">
            <thead>
              <tr className="text-left align-bottom">
                <th scope="col" className="py-1 pe-2 font-medium">
                  {words.reading}
                </th>
                {[words.kills, words.might].map((head) => (
                  <th
                    key={head}
                    scope="col"
                    className="py-1 ps-1 text-right font-medium whitespace-nowrap"
                  >
                    {head}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.rows.map(([reading, kills, might], i) => (
                <tr key={i} className="border-t border-rule align-top">
                  <th scope="row" className="py-1 pe-2 text-left font-normal whitespace-nowrap">
                    {reading}
                  </th>
                  <td className="py-1 ps-1 text-right whitespace-nowrap">{kills}</td>
                  <td className="py-1 ps-1 text-right whitespace-nowrap">{might}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-1 text-body-sm text-ink/80">{words.note}</p>
        </>
      )}
      <h4 className="mt-3 text-body-sm font-semibold">{words.places}</h4>
      <p className="text-body-sm text-ink/80">{words.placesNote}</p>
      {ghost && <p className="text-body-sm text-ink/80">{ghost.words.tap}</p>}
      <ul className="mt-1 text-body-sm">
        {data.places.map(([place, source, server, at], i) => (
          <li key={i} className="border-t border-rule py-1 first:border-t-0">
            {ghost && at ? (
              <GhostPlace {...at} />
            ) : (
              <span className="font-semibold tabular-nums">{place}</span>
            )}
            <span className="block text-ink/80">
              {source} · <span className="whitespace-nowrap">{server}</span>
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Where a timeline comes from: the card's own readings, and its check for when they changed. */
export interface TimelineSource extends TimelineOf {
  check: () => void;
  checking: boolean;
}
export const TimelineContext = createContext<TimelineSource>({
  url: "",
  event: 0,
  version: "",
  check: () => undefined,
  checking: false,
});

/** The rows, or what is said over the room the old ones keep. */
function TimelineView(props: {
  words: SceneWords["timeline"];
  data: TimelineData | null;
  shown: boolean;
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
}) {
  const { words, data, shown, loading, failed, onRetry } = props;
  return (
    <div className="grid">
      {!shown && (
        <p
          role="status"
          className="sticky top-20 col-start-1 row-start-1 mt-1 self-start text-body-sm"
        >
          {loading ? words.loading : words.failed}{" "}
          {failed && (
            <button
              type="button"
              className="tint-button inline-flex min-h-11 items-center px-2 font-semibold underline"
              onClick={onRetry}
            >
              {words.retry}
            </button>
          )}
        </p>
      )}
      {data && (
        <div className={`col-start-1 row-start-1 ${shown ? "" : "invisible"}`}>
          <TimelineTable data={data} words={words} />
        </div>
      )}
    </div>
  );
}

/** The newest answer, and the newest data, which only keeps its room while other data is asked for. */
type Timeline = { key: string; answer: TimelineAnswer; data: TimelineData | null };

const isData = (answer: TimelineAnswer | undefined): answer is TimelineData =>
  typeof answer === "object" && answer !== null;

/** One member's timeline as asked for: the newest data (kept while other data is asked for), whether it is
 * this member's and current (`shown`), still coming, or failed, and how to ask again. */
export interface TimelineState {
  data: TimelineData | null;
  shown: boolean;
  loading: boolean;
  failed: boolean;
  retry: () => void;
}

/**
 * A member's timeline (none for null): asked for after `waitMs`, and again when the card's readings change.
 * An answer from other readings is never shown: the card checks, and the timeline is then asked for again.
 */
export function useTimeline(uid: number | null, waitMs = 0): TimelineState {
  const { url, event, version, check, checking } = use(TimelineContext);
  const [tries, setTries] = useState(0);
  const [got, setGot] = useState<Timeline | null>(null);
  const key = [event, uid, version, tries].join("|");
  const take = useEffectEvent((answer: TimelineAnswer) => {
    setGot((was) => ({ key, answer, data: isData(answer) ? answer : (was?.data ?? null) }));
    if (answer === "changed") check();
  });
  useEffect(() => {
    if (uid === null) return;
    let drop: (() => void) | undefined;
    const stop = whenDue(waitMs, () => {
      drop = askTimeline({ url, event, version }, uid, (answer) => take(answer));
    });
    return () => {
      stop();
      drop?.();
    };
  }, [url, event, version, uid, key, waitMs]);
  const loading = got?.key !== key || (got.answer === "changed" && checking);
  return {
    data: got?.data ?? null,
    shown: !loading && isData(got?.answer),
    loading,
    failed: got !== null && !isData(got.answer),
    retry: () => setTries(tries + 1),
  };
}

/** The timeline the true-scale map already asks for its chosen member (issue 1044): the sheet uses it for
 * the same member instead of asking again. */
export const SharedTimeline = createContext<{ uid: number; state: TimelineState } | null>(null);

/** The member's timeline in their sheet. Until it comes, the old rows are hidden but keep their height, so
 * the sheet does not scroll by itself; Try again stays too, so it keeps the focus. Opened, it counts as
 * `timeline_step` (issue 1064). */
export function MemberTimeline({ words, uid }: { words: SceneWords; uid: number }) {
  useEffect(() => mapUsed("timeline_step"), []);
  const shared = use(SharedTimeline);
  const mine = shared?.uid === uid;
  const own = useTimeline(mine ? null : uid);
  const { data, shown, loading, failed, retry } = mine ? shared.state : own;
  return (
    <TimelineView {...{ data, shown, loading, failed }} words={words.timeline} onRetry={retry} />
  );
}
