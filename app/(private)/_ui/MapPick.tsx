"use client";

// One action for every list that names a member beside a map on the same page (issue 1088): a tap on the name
// chooses that member on the map, as Find does (KvkMapTrueScale's `useMapPick`): the map comes into view,
// glides to them and shows their strip and trail. Lists call `MapPickName`; none has logic of its own. By uid,
// in the page only: nothing goes to the address, storage, logs or analytics.
import { useEffect, useEffectEvent } from "react";

const bus = new EventTarget();
const PICK = "map-pick";

/** Chooses member `uid` on the page's map; nothing happens without one. */
export function pickOnMap(uid: number): void {
  bus.dispatchEvent(new CustomEvent<number>(PICK, { detail: uid }));
}

/** Calls `pick` with the uid of each name tapped; returns the way to stop. */
export function onMapPick(pick: (uid: number) => void): () => void {
  const on = (e: Event) => pick((e as CustomEvent<number>).detail);
  bus.addEventListener(PICK, on);
  return () => bus.removeEventListener(PICK, on);
}

/** The map's side: `pick` runs for each name tapped on the page. */
export function useMapPick(pick: (uid: number) => void): void {
  const run = useEffectEvent(pick);
  useEffect(() => onMapPick((uid) => run(uid)), []);
}

/** A member's name in a list: a 44 px button that chooses them on the page's map. */
export function MapPickName({
  uid,
  name,
  className = "",
}: {
  uid: number;
  name: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      data-map-pick={uid}
      className={`tint-button inline-flex min-h-11 min-w-0 items-center text-left underline decoration-dotted underline-offset-4 ${className}`}
      onClick={() => pickOnMap(uid)}
    >
      <bdi translate="no" className="min-w-0 truncate">
        {name}
      </bdi>
    </button>
  );
}
