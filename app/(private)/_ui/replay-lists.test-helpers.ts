// The thanks lists that session replay must not record (issue 549), rendered by the app's own components with
// invented names, for e2e/replay-lists.spec.ts. The spec runs this file with tsx, since Playwright compiles JSX
// its own way and only app/(private) imports lib/private (D71). It prints, as JSON, each list's HTML, the
// words to keep out of a recording, and the share button's label. No database, no server.
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { WORKSPACE_DICTIONARIES } from "@/lib/private/dictionary";
import { cardFormats } from "@/lib/private/member-card";
import type { MembersView } from "@/lib/private/members";

import { HomeMembers } from "./HomeMembers";
import { EffortCard } from "./InsightsEffort";
import { MembersThanks } from "./MembersThanks";
import { shareThanksProps } from "./share-thanks-data";
import { Matches, PickStep, usePick } from "./ShareThanksPick";

const t = WORKSPACE_DICTIONARIES.en;
const language = "en" as const;
const switches = { board: false, writing: false, channel: null };
/** Invented names, each with its own word lengths, so its stars are no other text's. */
const people = [
  { uid: 1, name: "Quillan of Emberfallow" },
  { uid: 2, name: "Ottoline de Marchbanksby" },
  { uid: 3, name: "Vex Thistlewhistledown" },
] as const;
const [first, second, third] = people;
const names = people.map((p) => p.name);

const view = {
  early: false,
  reads: [],
  week: [],
  members: people.map((p) => ({ ...p, reasons: [], officerStatus: null, awayUntil: null })),
  thanks: {
    donors: [],
    improved: [],
    steady: { help: [first], quests: [second] },
    progress: [{ ...third, adDone: false, squadGrowth: 0.12 }],
  },
} as unknown as MembersView;
const share = shareThanksProps({
  slug: "lnk",
  t,
  language,
  view,
  today: "2026-11-19",
  switches,
});

function Pick() {
  return createElement(PickStep, {
    pick: usePick(share.people),
    roster: share.roster,
    words: share.words,
    noteLimit: share.noteLimit,
  });
}

/** Each list, and its names with the words that say why they are in it. */
const lists: Record<string, [ReactElement, string[]]> = {
  home: [
    createElement(HomeMembers, {
      slug: "lnk",
      t,
      language,
      view,
      nudge: false,
      switches,
      followUp: null,
    }),
    [...names, "Helped the alliance every day", "Grew their main squad"],
  ],
  progress: [
    createElement(MembersThanks, {
      view: { ...view, thanks: { ...view.thanks, steady: { help: [], quests: [] } } },
      t,
      f: cardFormats(language, "Etc/GMT+2", new Date("2026-11-19T16:00:00Z")),
      share,
    }),
    [third.name, t["thanks.squadUp"]],
  ],
  pick: [createElement(Pick), [...names, t["thanks.helpLine"], t["thanks.squadUp"]]],
  add: [
    createElement(Matches, { found: share.roster, words: share.words, onPick: () => undefined }),
    names,
  ],
  quiet: [
    createElement(EffortCard, {
      slug: "lnk",
      t,
      noData: "—",
      share,
      effort: {
        based: [],
        leftOut: [],
        ranges: [],
        groups: [{ label: "Might", rows: [{ label: "Quests", value: "1", share: 1 }] }],
        quiet: [...people],
      },
    }),
    [...names, t["insights.quiet.head"], t["insights.quiet.lead"]],
  ],
};

process.stdout.write(
  JSON.stringify({
    share: t["share.open"],
    lists: Object.fromEntries(
      Object.entries(lists).map(([name, [element, hidden]]) => [
        name,
        { html: renderToStaticMarkup(element), hidden },
      ]),
    ),
  }),
);
