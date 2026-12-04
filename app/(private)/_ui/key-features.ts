// The features that read on the alliance's own tracker key, in the officer's words (issue 1233): the key card's
// lead and Home's, the key card's "Reads by itself" line, and the Features card's line on tracker calls. The
// names come from TRACKER_CALLS and the Features switches, so a feature added there is named everywhere.
import type { AllianceFeaturesView } from "@/lib/private/alliance-features";
import type { WorkspaceDictionary } from "@/lib/private/dictionary";
import { fill } from "@/lib/words";
import { TRACKER_CALLS, type Feature } from "@/lib/workspace-features";

/** "Squads from the tracker, Raid Shield check and Recruit check". */
function featureNames(features: readonly Feature[], t: WorkspaceDictionary, language: string) {
  const names = features.map((f) => t[`switches.name.${f}`]);
  return new Intl.ListFormat(language, { type: "conjunction" }).format(names);
}

/** Every feature that reads on a key: the key card's lead. */
export const keyFeatures = (t: WorkspaceDictionary, language: string) =>
  featureNames(Object.keys(TRACKER_CALLS) as Feature[], t, language);

/** The features on the Features card that read on the key. */
const offered = (view: AllianceFeaturesView) =>
  view.groups.flatMap((g) => g.features).filter((f) => f.calls !== null);

/**
 * Under a working key: what reads by itself on it, and what is still off in Features; null when the site's
 * owner offers none of those features.
 */
export function keyRuns(
  view: AllianceFeaturesView,
  t: WorkspaceDictionary,
  language: string,
): string | null {
  const all = offered(view);
  if (all.length === 0) return null;
  const names = (on: boolean) =>
    featureNames(
      all.filter((f) => f.on === on).map((f) => f.feature),
      t,
      language,
    );
  if (!all.some((f) => f.on)) return fill(t["key.runsNone"], { features: names(false) });
  const runs = fill(t["key.runs"], { features: names(true) });
  if (all.every((f) => f.on)) return runs;
  return `${runs} ${fill(t["key.runsOff"], { features: names(false) })}`;
}

/** The Features card's line on tracker calls: about how many a day, or that nothing on spends one. */
export function estimateLine(
  view: AllianceFeaturesView,
  t: WorkspaceDictionary,
  language: string,
): string {
  const { daily, peak } = view.estimate;
  if (peak === 0) {
    const spenders = offered(view).map((f) => f.feature);
    if (spenders.length === 0) return t["switches.estimateNoCalls"];
    return fill(t["switches.estimateZero"], { features: featureNames(spenders, t, language) });
  }
  const n = (x: number) => new Intl.NumberFormat(language).format(x);
  return fill(t[peak > daily ? "switches.estimatePeak" : "switches.estimate"], {
    daily: n(daily),
    peak: n(peak),
    members: n(view.members),
  });
}
