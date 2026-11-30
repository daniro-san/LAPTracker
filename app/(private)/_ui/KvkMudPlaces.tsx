// Insights → KvK map at a fight reading (issue 1005 phase 1b, D163 amendment 2026-11-29b): the own members'
// last known places from their tracker history in that reading's 15 minutes, one plot per server (home first),
// with the mud drawn. Places are not coloured, named, sorted or scored; the counts are words beside each plot
// (D68). The note that a place is not where a kill happened stays beside them. ph-no-capture.
import { CASTLE, CASTLE_ZONE, MUD_TILES } from "@/config/kvk-map";
import { getEnv } from "@/lib/env";
import type { WorkspaceDictionary } from "@/lib/private/dictionary";
import type { MudPlaces, MudServer } from "@/lib/private/kvk-mud";
import { serverClock } from "@/lib/private/read-status";
import { fill } from "@/lib/words";

import { CastleGround, Footprint } from "./KvkMapArt";

/** The mud's square on the grid: every castle-zone point's reach. */
const ZONE = {
  x1: Math.min(...CASTLE_ZONE.map((c) => c.x)) - MUD_TILES,
  x2: Math.max(...CASTLE_ZONE.map((c) => c.x)) + MUD_TILES,
  y1: Math.min(...CASTLE_ZONE.map((c) => c.y)) - MUD_TILES,
  y2: Math.max(...CASTLE_ZONE.map((c) => c.y)) + MUD_TILES,
};

/** `trueScale` (the `kvk-map-a2` flag) draws each place, the castle and its turrets at their footprint in
 * tiles, as the KvK map at true scale; off, dots and a ring. */
function Plot({ places, trueScale }: Pick<MudServer, "places"> & { trueScale: boolean }) {
  const xs = [ZONE.x1, ZONE.x2, ...places.map((p) => p.x)];
  const ys = [ZONE.y1, ZONE.y2, ...places.map((p) => p.y)];
  const [x1, x2, y1, y2] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const span = Math.max(x2 - x1, y2 - y1) * 1.1;
  const [cx, cy] = [(x1 + x2) / 2, (y1 + y2) / 2];
  // y grows upward on the game's grid, as on the map above.
  const box = `${cx - span / 2} ${-cy - span / 2} ${span} ${span}`;
  const r = span / 70;
  return (
    <svg
      viewBox={box}
      aria-hidden="true"
      className="mt-1 aspect-square w-full max-w-80 border border-rule"
    >
      <rect
        x={ZONE.x1}
        y={-ZONE.y2}
        width={ZONE.x2 - ZONE.x1}
        height={ZONE.y2 - ZONE.y1}
        className="fill-plum/10 stroke-plum"
        strokeWidth={r / 3}
        strokeDasharray={`${r} ${r / 2}`}
      />
      {trueScale ? (
        <>
          <CastleGround {...CASTLE} />
          {places.map((p, i) => (
            <Footprint key={i} x={p.x} y={p.y} />
          ))}
        </>
      ) : (
        <>
          <circle
            cx={CASTLE.x}
            cy={-CASTLE.y}
            r={r * 1.4}
            className="fill-none stroke-ink/60"
            strokeWidth={r / 3}
          />
          {places.map((p, i) => (
            <circle key={i} cx={p.x} cy={-p.y} r={r} className="fill-ink" />
          ))}
        </>
      )}
    </svg>
  );
}

export function KvkMudPlaces({
  mud,
  t,
  trueScale = false,
}: {
  mud: MudPlaces;
  t: WorkspaceDictionary;
  trueScale?: boolean;
}) {
  const clock = (at: Date) => serverClock(getEnv().SERVER_TZ, at);
  const name = (s: MudServer) =>
    s.home
      ? t["insights.map.mud.home"]
      : s.sid === null
        ? t["insights.map.mud.unknown"]
        : fill(t["insights.map.mud.server"], { sid: s.sid });
  return (
    <section
      aria-labelledby="kvk-mud-places"
      className="ph-no-capture mt-4 border-t border-rule pt-3"
    >
      <h3 id="kvk-mud-places" className="font-subhead text-display-sm">
        {t["insights.map.mud.head"]}
      </h3>
      <p className="text-body-sm text-ink/80">
        {fill(t["insights.map.mud.note"], {
          first: clock(mud.first),
          last: clock(mud.last),
          d: MUD_TILES,
        })}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {mud.servers.map((s) => {
          const counts = fill(t["insights.map.mud.count"], {
            n: s.places.length,
            m: s.places.filter((p) => p.mud).length,
          });
          return (
            <figure key={s.sid ?? "none"} className="mt-2">
              <figcaption className="text-body-sm">
                <span className="font-semibold">{name(s)}</span> · {counts}
              </figcaption>
              <Plot places={s.places} trueScale={trueScale} />
            </figure>
          );
        })}
      </div>
    </section>
  );
}
