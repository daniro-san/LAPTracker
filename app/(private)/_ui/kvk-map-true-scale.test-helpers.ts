// The true-scale map's tests' invented scene: a wide plot, a member at a place, and a scene of them round the
// castle at (500, 500). No real names or places.
import type { SceneData, SceneDot } from "./kvk-map-view";

export const WIDE = { w: 1200, h: 600 };
export const dot = (uid: number, x: number, y: number): SceneDot => ({
  uid,
  name: `Member ${uid}`,
  kills: null,
  facts: [],
  href: `/w/alpha/members/${uid}`,
  x,
  y,
  band: "unknown",
  shield: "unknown",
  shieldText: null,
});
export const data = (dots: SceneDot[], clusters: SceneData["clusters"] = []): SceneData => ({
  dots,
  absent: [],
  castle: { x: 500, y: 500 },
  clusters,
  hasGains: false,
  shields: false,
  reading: "start",
  readingIndex: 0,
  timeline: { url: "", event: 1 },
});

/** Another alliance's centre and its label. */
export const clusterAt = (tag: string, n: number, x: number, y: number) => ({
  label: `${tag} · ${n}`,
  tag,
  count: String(n),
  x,
  y,
});
