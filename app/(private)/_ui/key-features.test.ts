// The features that read on the tracker key, in the officer's words (issue 1233): under a working key, what reads
// by itself and what is still off; on the Features card, which features would spend calls when none on does.
import { describe, expect, it } from "vitest";

import type { AllianceFeature, AllianceFeaturesView } from "@/lib/private/alliance-features";
import { WORKSPACE_DICTIONARIES } from "@/lib/private/dictionary";

import { estimateLine, keyRuns } from "./key-features";

const t = WORKSPACE_DICTIONARIES.en;

/** A Features card with Roll call and the three features that read on the key, `on` the ones ticked. */
function view(on: string[], estimate = { daily: 0, peak: 0 }): AllianceFeaturesView {
  const f = (feature: AllianceFeature["feature"], calls: number | null): AllianceFeature => ({
    feature,
    on: on.includes(feature),
    calls: calls === null ? null : { n: calls, weekly: false },
  });
  return {
    groups: [
      { group: "tabs", features: [f("roll_call", null)] },
      {
        group: "data",
        features: [f("squads", 106), f("shield_check", 300), f("recruit_check", 20)],
      },
    ],
    estimate,
    members: 100,
  };
}

describe("the features that read on the tracker key", () => {
  it("says under a working key what reads by itself on it and what is still off in Features", () => {
    expect(keyRuns(view(["roll_call"]), t, "en")).toBe(
      "Nothing reads on this key yet. Turn on Squads from the tracker, Raid Shield check, and Recruit check in Features.",
    );
    expect(keyRuns(view(["squads"]), t, "en")).toBe(
      "Reads by itself on this key: Squads from the tracker. Off in Features: Raid Shield check and Recruit check.",
    );
    expect(keyRuns(view(["squads", "shield_check", "recruit_check"]), t, "en")).toBe(
      "Reads by itself on this key: Squads from the tracker, Raid Shield check, and Recruit check.",
    );
    // The site's owner offers none of them: nothing to say.
    expect(keyRuns({ ...view([]), groups: view([]).groups.slice(0, 1) }, t, "en")).toBeNull();
  });

  it("names the features that would spend calls when none that is on does, instead of about 0 a day", () => {
    expect(estimateLine(view(["roll_call"]), t, "en")).toBe(
      "None of the features you turned on use tracker calls. Only Squads from the tracker, Raid Shield check, and Recruit check use them, from your tracker key.",
    );
    expect(estimateLine({ ...view([]), groups: view([]).groups.slice(0, 1) }, t, "en")).toBe(
      "None of these features use tracker calls.",
    );
    expect(estimateLine(view(["squads"], { daily: 106, peak: 106 }), t, "en")).toBe(
      "Tracker calls with your choices: about 106 a day, of the 1,000 calls a key has each day. Counted for 100 members.",
    );
  });
});
