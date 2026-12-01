"use client";

// Choosing a caravan seat's or standby's member (issues 300, 354, 1059): the suggestions first, each one tap;
// then type part of a name and the alliance's newest roster is filtered as you type, by name key (D74), so
// case, accents, emoji and decoration do not matter. Members already in another pick that this one can't
// share are shown with that pick's name but cannot be chosen: one person never holds both seats, and a
// standby is never seated. Issue 1130 (D179): below the suggestions, the members who asked for this pick and
// can take it, oldest ask first; asking is not a promise, the officer still chooses.
import { useState } from "react";

import { Sheet } from "@/lib/brand/components/Sheet";
import { searchRoster } from "@/lib/private/roster-search";
import { fill } from "@/lib/words";

import type { CalendarSheetWords, Member, SuggestedMember } from "./calendar-data";
import { Labeled, TextInput } from "./CalendarFields";
import { sheetWords } from "./sheet-words";

/** A list of members, each one tap, with why they are there; or a line when the list is empty. */
function Suggested({
  id,
  head,
  suggested,
  none,
  how,
  words,
  onPick,
}: {
  id: string;
  head: string;
  suggested: SuggestedMember[];
  none: string;
  how?: string;
  words: CalendarSheetWords;
  onPick: (m: Member) => void;
}) {
  return (
    <section aria-labelledby={id} className="mt-3">
      <h3 id={id} className="text-body-sm font-semibold">
        {head}
      </h3>
      {suggested.length === 0 ? (
        <p className="mt-1 text-body-sm">{none}</p>
      ) : (
        // ph-no-capture (issue 549): the suggestions come in order of the week's blended signals.
        <ul className="ph-no-capture mt-1">
          {suggested.map((m) => (
            <li key={m.uid} className="border-t border-rule">
              <button
                type="button"
                onClick={() => onPick(m)}
                className="flex min-h-11 w-full items-center justify-between gap-3 py-2 text-left"
              >
                <span className="min-w-0">
                  <span translate="no" className="block truncate font-semibold">
                    {m.name}
                  </span>
                  <span className="block text-body-sm text-ink/75">{m.why}</span>
                </span>
                <span className="shrink-0 text-body-sm text-plum">
                  {words["calendar.pick.choose"]}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {how && <p className="mt-1 text-[12px] leading-4 text-ink/70">{how}</p>}
    </section>
  );
}

/** The roster's members the search found; one already in a pick this one can't share is shown, not chosen. */
function Found(props: {
  found: Member[];
  taken: { uid: number; role: string }[];
  words: CalendarSheetWords;
  onPick: (m: Member) => void;
}) {
  return (
    <ul className="mt-2">
      {props.found.map((m) => {
        const taken = props.taken.find((x) => x.uid === m.uid);
        return (
          <li key={m.uid} className="border-t border-rule">
            <button
              type="button"
              disabled={taken !== undefined}
              onClick={() => props.onPick(m)}
              className="flex min-h-11 w-full items-center justify-between gap-3 py-2 text-left disabled:opacity-60"
            >
              <span translate="no" className="min-w-0 truncate font-semibold">
                {m.name}
              </span>
              <span className="shrink-0 text-body-sm text-plum">
                {taken ? taken.role : props.words["calendar.pick.choose"]}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function RosterPicker(props: {
  role: string;
  roster: Member[];
  /** The suggested members, with their reasons (issues 354, 1059), and how they are chosen. */
  suggested: SuggestedMember[];
  how: string;
  /** Issue 1130: the members who asked for this pick and can take it, and the list's heading. */
  asked: SuggestedMember[];
  askedHead: string;
  /** Members this pick can't take, each with the name of the pick they are in. */
  taken: { uid: number; role: string }[];
  words: CalendarSheetWords;
  onPick: (m: Member) => void;
  onClose: () => void;
}) {
  const { words } = props;
  const [query, setQuery] = useState("");
  const found = searchRoster(query, props.roster);
  return (
    <Sheet
      labelledBy="pick-title"
      onCancel={props.onClose}
      title={fill(words["calendar.pick.title"], { role: props.role })}
      words={sheetWords(words)}
    >
      <Suggested
        id="pick-suggested"
        head={words["calendar.suggest.head"]}
        suggested={props.suggested}
        none={words["calendar.suggest.none"]}
        how={props.how}
        words={words}
        onPick={props.onPick}
      />
      {props.asked.length > 0 && (
        <Suggested
          id="pick-asked"
          head={props.askedHead}
          suggested={props.asked}
          none=""
          words={words}
          onPick={props.onPick}
        />
      )}
      {props.roster.length === 0 ? (
        <p className="mt-3">{words["calendar.pick.noRoster"]}</p>
      ) : (
        <Labeled
          id="pick-q"
          label={words["calendar.pick.search"]}
          hint={words["calendar.pick.hint"]}
        >
          <TextInput
            id="pick-q"
            type="search"
            autoComplete="off"
            maxLength={64}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </Labeled>
      )}
      {query.trim() !== "" && found.length === 0 && (
        <p className="mt-3">{words["calendar.pick.none"]}</p>
      )}
      <Found found={found} taken={props.taken} words={words} onPick={props.onPick} />
    </Sheet>
  );
}
