"use client";

// The desk map's Now view (issue 1088), drawn from its words (map-now-data.ts): the trail's range (3, 7 or
// 14 days, 7 first) over the shared map (MapShown, the same scene as the KvK map's). A chosen member's trail
// and list of places are cut to the range here, from the stops the server sent; their newest place always
// stays. Nothing goes to the address, storage, logs or analytics but `now_open` when the card is seen.
import { useMemo, useState, type ReactNode } from "react";

import { MapShown } from "./KvkMapBody";
import type { NowModel } from "./map-now-data";
import { Toggle } from "./MapToggle";

const DAY_MS = 86_400_000;

/** Each member's trail and places cut to the last `days`, their newest place kept. */
export function trailsIn(model: Pick<NowModel, "scene" | "stops" | "at">, days: number) {
  const since = model.at - days * DAY_MS;
  const keep = (uid: number) => (_: unknown, k: number, all: unknown[]) =>
    k === all.length - 1 || (model.stops[uid]?.[k] ?? 0) >= since;
  return Object.fromEntries(
    Object.entries(model.scene.trails ?? {}).map(([key, t]) => {
      const uid = Number(key);
      return [uid, { ...t, places: t.places.filter(keep(uid)), trail: t.trail.filter(keep(uid)) }];
    }),
  );
}

const NO_CHECK = { check: () => undefined, checking: false, version: "" };

/** The trail's range: one 44 px button per choice, the chosen one pressed, with its ✓. */
function Range({ model, days, set }: { model: NowModel; days: number; set: (n: number) => void }) {
  return (
    <div
      role="group"
      aria-label={model.days.label}
      className="mt-1 flex flex-wrap items-center gap-1"
    >
      <span className="me-1 text-body-sm text-ink/70">{model.days.label}</span>
      {model.days.options.map((o) => (
        <Toggle
          key={o.days}
          on={o.days === days}
          className="tint-button inline-flex min-h-11 items-center gap-1 px-3 text-body-sm font-semibold aria-pressed:bg-plum aria-pressed:text-paper"
          onClick={() => set(o.days)}
        >
          {o.label}
        </Toggle>
      ))}
    </div>
  );
}

/** `range` false: no trail range (the war room, whose members have their newest place only); `under`: the
 * caller's own lines right under the map. */
export function NowMapBody({
  model,
  range = true,
  under,
}: {
  model: NowModel;
  range?: boolean;
  under?: ReactNode;
}) {
  const [days, setDays] = useState(model.days.chosen);
  const shown = useMemo(
    () => ({ ...model, scene: { ...model.scene, trails: trailsIn(model, days) } }),
    [model, days],
  );
  return (
    <>
      {model.based && <p className="text-body-sm text-ink/80">{model.based}</p>}
      <MapShown
        model={shown}
        live={NO_CHECK}
        notice={null}
        trueScale
        above={range && <Range model={model} days={days} set={setDays} />}
        under={under}
      />
    </>
  );
}
