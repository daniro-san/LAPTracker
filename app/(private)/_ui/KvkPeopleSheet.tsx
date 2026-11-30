"use client";

// The KvK plan's "Add people" sheet (issue 790, D161): the members the roll call asks (away members left out,
// D103), searchable by name, each with the lines the page wrote under the name (issue 1032), in name order.
// One sheet for a role's people and for a team's lead and people (issue 1053): `state` says per member
// whether they can be added, are in already, or are in a team. `onClose` says whether anyone was added while
// it was open (issue 1064's `ws_kvk_plan_picker_opened`, which the role picker sends).
import { useState } from "react";

import { Sheet, type SheetWords } from "@/lib/brand/components/Sheet";
import type { KvkPlanWords } from "@/lib/private/dictionary.kvk-plan";
import { searchRoster } from "@/lib/private/roster-search";

import { Labeled, TextInput } from "./CalendarFields";

/** `lines`: issue 1032's words under the name; `squad` and `usual` feed the teams' suggestions (issue 1053). */
export type Member = {
  uid: number;
  name: string;
  away: boolean;
  lines: string[];
  squad: number | null;
  usual: boolean | null;
};

export type PickState = "add" | "added" | "taken";

const LABEL = {
  add: "kvkPlan.pick.add",
  added: "kvkPlan.pick.added",
  taken: "kvkPlan.teams.inTeam",
} as const satisfies Record<PickState, keyof KvkPlanWords>;

export function PeopleSheet(props: {
  title: string;
  members: Member[];
  words: KvkPlanWords;
  sheet: SheetWords;
  state: (uid: number) => PickState;
  onAdd: (uid: number) => void;
  onClose: (picked: boolean) => void;
}) {
  const { words } = props;
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState(false);
  const coming = props.members.filter((m) => !m.away);
  const shown = query.trim() === "" ? coming : searchRoster(query, coming);
  return (
    <Sheet
      labelledBy="kvk-pick-title"
      onCancel={() => props.onClose(picked)}
      title={props.title}
      words={props.sheet}
    >
      {props.members.length === 0 ? (
        <p className="mt-3">{words["kvkPlan.pick.noRoster"]}</p>
      ) : (
        <Labeled
          id="kvk-pick-q"
          label={words["kvkPlan.pick.search"]}
          hint={words["kvkPlan.pick.hint"]}
        >
          <TextInput
            id="kvk-pick-q"
            type="search"
            autoComplete="off"
            maxLength={64}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </Labeled>
      )}
      {query.trim() !== "" && shown.length === 0 && (
        <p className="mt-3">{words["kvkPlan.pick.none"]}</p>
      )}
      <ul className="ph-no-capture mt-2">
        {shown.map((m) => {
          const state = props.state(m.uid);
          return (
            <li key={m.uid} className="border-t border-rule">
              <button
                type="button"
                disabled={state !== "add"}
                onClick={() => {
                  setPicked(true);
                  props.onAdd(m.uid);
                }}
                className="flex min-h-11 w-full items-center justify-between gap-3 py-2 text-left disabled:opacity-60"
              >
                <span className="min-w-0">
                  <span translate="no" className="block truncate font-semibold">
                    {m.name}
                  </span>
                  {m.lines.map((line) => (
                    <span key={line} className="block text-body-sm">
                      {line}
                    </span>
                  ))}
                </span>
                <span className="shrink-0 text-body-sm text-plum">{words[LABEL[state]]}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}
