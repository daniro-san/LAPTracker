// A member's timeline in their sheet on the desk KvK map: a row per reading with the kills and might
// changes, then their last known places (issue 972), each place or "Not seen" with its source and the data's
// own time, and its server. Every word comes from the server.
import type { TimelineData } from "./kvk-map-live";
import type { SceneWords } from "./KvkMapControls";

/** The steps, then the member's last known places, each with its source and time, and its server. */
export function TimelineTable({
  data,
  words,
}: {
  data: TimelineData;
  words: SceneWords["timeline"];
}) {
  return (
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
      <h4 className="mt-3 text-body-sm font-semibold">{words.places}</h4>
      <p className="text-body-sm text-ink/80">{words.placesNote}</p>
      <ul className="mt-1 text-body-sm">
        {data.places.map(([place, source, server], i) => (
          <li key={i} className="border-t border-rule py-1 first:border-t-0">
            <span className="font-semibold tabular-nums">{place}</span>
            <span className="block text-ink/80">
              {source} · <span className="whitespace-nowrap">{server}</span>
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}
