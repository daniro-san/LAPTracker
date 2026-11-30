"use client";

// A KvK plan's teams (issue 1053): each lead with the people who reinforce them and move with them. "Suggest
// teams" takes the leads already here, or the people of the rally role, and fills each empty team with 2 to
// 4 people of close top squads who are usually in game at the KvK's hour (lib/private/kvk-teams.ts); a
// suggestion is marked "Suggested" until the officer accepts or clears it, and they swap people with × and
// "Add people". Nobody is in two teams. No figure, order or label of weight here (D75): teams and people in
// name order; members with no squad reading are listed under "not grouped yet", never left out.
import { useState } from "react";

import { buttonClass } from "@/lib/brand/components/Button";
import { chip } from "@/lib/brand/components/controls";
import type { SheetWords } from "@/lib/brand/components/Sheet";
import { Tag } from "@/lib/brand/components/Tag";
import type { KvkPlanWords } from "@/lib/private/dictionary.kvk-plan";
import {
  notGrouped,
  proposedLeads,
  suggestTeams,
  TEAM_MAX,
  TEAMS_MAX,
} from "@/lib/private/kvk-teams";
import { fill } from "@/lib/words";

import { PeopleSheet, type Member } from "./KvkPeopleSheet";

export type Team = { lead: number; uids: number[]; suggested: boolean };

const LINK =
  "inline-flex min-h-11 items-center font-semibold text-plum underline underline-offset-4";

type Props = {
  teams: Team[];
  onChange: (teams: Team[]) => void;
  members: Member[];
  /** The plan's roles as being edited: the rally role's people are the proposed leads. */
  roles: { name: string; uids: number[] }[];
  /** The rally role's name in every desk language, and in the officer's. */
  rallyNames: string[];
  rally: string;
  squadsOn: boolean;
  /** The KvK's hour, "12:00". */
  time: string;
  words: KvkPlanWords;
  sheet: SheetWords;
};

function TeamCard(props: {
  team: Team;
  name: (uid: number) => string;
  missed: boolean;
  words: KvkPlanWords;
  onChange: (team: Team) => void;
  onRemove: () => void;
  onPick: () => void;
}) {
  const { team, words: w } = props;
  const lead = props.name(team.lead);
  const named = [...team.uids].sort((a, b) => props.name(a).localeCompare(props.name(b), "en"));
  return (
    <li className="border-t border-rule py-3">
      <p className="flex flex-wrap items-baseline gap-x-3">
        <span translate="no" className="font-semibold">
          {fill(w["kvkPlan.teams.team"], { lead })}
        </span>
        {team.suggested && <Tag tone="progress">{w["kvkPlan.teams.suggested"]}</Tag>}
      </p>
      {team.uids.length === 0 ? (
        <p className="mt-2 text-body-sm">
          {w[props.missed ? "kvkPlan.teams.noSuggestion" : "kvkPlan.teams.nobody"]}
        </p>
      ) : (
        <ul className="ph-no-capture mt-2 flex flex-wrap gap-2">
          {named.map((uid) => (
            <li key={uid}>
              <button
                type="button"
                className={chip()}
                aria-label={fill(w["kvkPlan.teams.removePerson"], { name: props.name(uid), lead })}
                onClick={() =>
                  props.onChange({ ...team, uids: team.uids.filter((u) => u !== uid) })
                }
              >
                <span translate="no">{props.name(uid)}</span>
                <span aria-hidden="true">×</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2">
        {team.suggested && (
          <>
            <button
              type="button"
              className={buttonClass("primary")}
              aria-label={fill(w["kvkPlan.teams.acceptOf"], { lead })}
              onClick={() => props.onChange({ ...team, suggested: false })}
            >
              {w["kvkPlan.teams.accept"]}
            </button>
            <button
              type="button"
              className={buttonClass("secondary")}
              aria-label={fill(w["kvkPlan.teams.clearOf"], { lead })}
              onClick={() => props.onChange({ ...team, uids: [], suggested: false })}
            >
              {w["kvkPlan.teams.clear"]}
            </button>
          </>
        )}
        {team.uids.length < TEAM_MAX && (
          <button type="button" className={buttonClass("secondary")} onClick={props.onPick}>
            {w["kvkPlan.add"]}
          </button>
        )}
        <button type="button" className={LINK} onClick={props.onRemove}>
          {w["kvkPlan.teams.remove"]}
        </button>
      </p>
    </li>
  );
}

/** The teams after "Suggest teams": the rally role's leads join, and each empty team gets its suggestion. */
function suggested(props: Props): { teams: Team[]; missed: number[] } {
  const taken = new Set(props.teams.flatMap((t) => [t.lead, ...t.uids]));
  const leads = proposedLeads(props.roles, props.rallyNames).filter((u) => !taken.has(u));
  const fresh = leads.map((lead) => ({ lead, uids: [], suggested: false }));
  const all = [...props.teams, ...fresh].slice(0, TEAMS_MAX);
  const found = suggestTeams(props.members, all);
  return {
    teams: all.map((t) => {
      const uids = found.get(t.lead);
      return uids ? { ...t, uids, suggested: true } : t;
    }),
    missed: all.filter((t) => t.uids.length === 0 && !found.has(t.lead)).map((t) => t.lead),
  };
}

/** "Add a lead" (no `team`) or a team's "Add people": nobody already in a team can be added. */
function TeamSheet(props: Props & { team: Team | undefined; name: string; onDone: () => void }) {
  const { teams, team, words: w } = props;
  const taken = new Set(teams.flatMap((t) => [t.lead, ...t.uids]));
  return (
    <PeopleSheet
      title={
        team ? fill(w["kvkPlan.teams.pickTeam"], { lead: props.name }) : w["kvkPlan.teams.pickLead"]
      }
      members={props.members}
      words={w}
      sheet={props.sheet}
      state={(uid) => (taken.has(uid) ? "taken" : "add")}
      onAdd={(uid) => {
        const added = team
          ? teams.map((t) => (t.lead === team.lead ? { ...t, uids: [...t.uids, uid] } : t))
          : [...teams, { lead: uid, uids: [], suggested: false }];
        props.onChange(added);
        if (!team || team.uids.length + 1 >= TEAM_MAX) props.onDone();
      }}
      onClose={props.onDone}
    />
  );
}

export function KvkTeams(props: Props) {
  const { teams, words: w } = props;
  const byUid = new Map(props.members.map((m) => [m.uid, m]));
  const name = (uid: number) => byUid.get(uid)?.name ?? "";
  const [picking, setPicking] = useState<"lead" | number | null>(null);
  const [missed, setMissed] = useState<number[]>([]);
  const set = (team: Team) => props.onChange(teams.map((t) => (t.lead === team.lead ? team : t)));
  function suggest() {
    const next = suggested(props);
    props.onChange(next.teams);
    setMissed(next.missed);
  }
  const team = typeof picking === "number" ? teams.find((t) => t.lead === picking) : undefined;
  const loose = props.squadsOn ? notGrouped(props.members, teams) : [];
  return (
    <section aria-labelledby="kvk-teams" className="mt-4 border-t border-rule pt-3">
      <h2 id="kvk-teams" className="font-subhead text-display-sm">
        {w["kvkPlan.teams.head"]}
      </h2>
      <p className="mt-1 text-body-sm">{fill(w["kvkPlan.teams.intro"], { time: props.time })}</p>
      {teams.length === 0 && (
        <p className="mt-2 text-body-sm">
          {fill(w["kvkPlan.teams.noLeads"], { role: props.rally })}
        </p>
      )}
      <ul className="mt-2">
        {[...teams]
          .sort((a, b) => name(a.lead).localeCompare(name(b.lead), "en"))
          .map((t) => (
            <TeamCard
              key={t.lead}
              team={t}
              name={name}
              missed={missed.includes(t.lead)}
              words={w}
              onChange={set}
              onRemove={() => props.onChange(teams.filter((x) => x.lead !== t.lead))}
              onPick={() => setPicking(t.lead)}
            />
          ))}
      </ul>
      <p className="mt-2 flex flex-wrap gap-3 border-t border-rule pt-3">
        {props.squadsOn && (
          <button type="button" className={buttonClass("secondary")} onClick={suggest}>
            {w["kvkPlan.teams.suggest"]}
          </button>
        )}
        {teams.length < TEAMS_MAX && (
          <button
            type="button"
            className={buttonClass("secondary")}
            onClick={() => setPicking("lead")}
          >
            {w["kvkPlan.teams.addLead"]}
          </button>
        )}
      </p>
      {loose.length > 0 && (
        <p className="ph-no-capture mt-2 text-body-sm">
          {`${w["kvkPlan.teams.notGrouped"]} `}
          <span translate="no">{loose.map((m) => m.name).join(", ")}</span>
        </p>
      )}
      {picking !== null && (
        <TeamSheet
          {...props}
          team={team}
          name={team ? name(team.lead) : ""}
          onDone={() => setPicking(null)}
        />
      )}
    </section>
  );
}
