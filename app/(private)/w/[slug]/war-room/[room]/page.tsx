// /w/[slug]/war-room/[room] (issue 1029, D187): one war room, for an alliance that has accepted it. The
// alliances in it, the invites waiting (each with who invited it), "Invite an alliance" while there is room
// under the cap of 10, the removal votes with their count and end, a vote button per other alliance (none with
// only two in), and Leave. Any other alliance, invited, removed or never in, gets 404 as for a room that does
// not exist. Behind the `war-room` flag and the Insights switch (D126); officers only (requireWorkspace, D71);
// a read-only seat sees it without its buttons (`data-write`, D181). Alliances only, by tag. The map (PR 2):
// each accepted alliance's last known area, the viewer's own included, with the numbers as text under it; the
// viewer's own members only after "Show our members" (`?members=1`, off at first), which reads them on the
// server for its own alliance only. The city split (PR 3) right under the map: the planned cities as text,
// the viewer's own flags and its picks (WarRoomCities.tsx), and the plan as a PNG (PR 5). The whole page is outside session replay
// (`ph-no-capture`).
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { PageHead } from "@/lib/brand/components/layout/PageHead";
import { dateWords } from "@/lib/date-words";
import { isOn } from "@/lib/flags";
import type { WorkspaceDictionary } from "@/lib/private/dictionary";
import {
  allianceText,
  WAR_ROOM_CAP,
  warRoomView,
  type RoomAlliance,
  type RoomView,
} from "@/lib/private/war-room";
import { warRoomMap } from "@/lib/private/war-room-map";
import { fill } from "@/lib/words";

import { SignedInFrame } from "../../../../_ui/Frame";
import { NowMapBody } from "../../../../_ui/NowMapBody";
import { openRollCall } from "../../../../_ui/roll-call-page";
import { warRoomMapModel, type RoomMapModel } from "../../../../_ui/war-room-map-data";
import { choiceText, errorsOf, LINK, roomName, ROW } from "../../../../_ui/war-room-words";
import { WarRoomButtons, WarRoomPick } from "../../../../_ui/WarRoomActions";
import { WarRoomCities } from "../../../../_ui/WarRoomCities";

const ROOM = /^[1-9]\d{0,8}$/;

type Props = { room: RoomView; slug: string; t: WorkspaceDictionary };

const Tag = ({ a, t }: { a: RoomAlliance; t: WorkspaceDictionary }) => (
  <>
    <bdi className="font-semibold">{allianceText(a)}</bdi>
    {a.name && a.tag && <bdi> {a.name}</bdi>}
    {a.own && <span className="text-ink/75"> · {t["warRoom.you"]}</span>}
  </>
);

function Section(props: { id: string; head: string; children: ReactNode; className?: string }) {
  return (
    <section aria-labelledby={props.id} className={props.className ?? "mt-6"}>
      <h2 id={props.id} className="font-subhead">
        {props.head}
      </h2>
      {props.children}
    </section>
  );
}

function Alliances({ room, t }: Props) {
  return (
    <>
      <Section id="war-room-in" head={t["warRoom.members.head"]}>
        <ul className="mt-2">
          {room.accepted.map((a) => (
            <li key={a.unionId} className={ROW}>
              <Tag a={a} t={t} />
            </li>
          ))}
        </ul>
      </Section>
      <Section id="war-room-pending" head={t["warRoom.pending.head"]}>
        {room.invited.length === 0 ? (
          <p className="mt-2">{t["warRoom.pending.none"]}</p>
        ) : (
          <ul className="mt-2">
            {room.invited.map((a) => (
              <li key={a.unionId} className={ROW}>
                <Tag a={a} t={t} />
                {a.by && (
                  <span className="block text-body-sm text-ink/75">
                    {fill(t["warRoom.pending.by"], { by: allianceText(a.by) })}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}

function Invite({ room, slug, t }: Props) {
  const left = room.room;
  return (
    <Section id="war-room-invite" head={t["warRoom.invite.head"]}>
      <p className="mt-2 text-body-sm">
        {left === 0
          ? fill(t["warRoom.invite.full"], { cap: WAR_ROOM_CAP })
          : fill(t["warRoom.invite.room"], { n: left, cap: WAR_ROOM_CAP })}
      </p>
      {left > 0 &&
        (room.choices.length === 0 ? (
          <p className="mt-2">{t["warRoom.start.none"]}</p>
        ) : (
          <WarRoomPick
            slug={slug}
            id="war-room-invite-pick"
            room={room.id}
            choices={room.choices.map(choiceText)}
            words={{
              pick: t["warRoom.start.pick"],
              choose: t["warRoom.start.choose"],
              go: t["warRoom.invite.go"],
            }}
            errors={errorsOf(t)}
          />
        ))}
    </Section>
  );
}

function VoteRow({ room, slug, t, a, at }: Props & { a: RoomAlliance; at: (d: Date) => string }) {
  const vote = room.votes.find((v) => v.target.unionId === a.unionId);
  const tag = allianceText(a);
  return (
    <li className={ROW}>
      {vote && (
        <p className="text-body-sm">
          {fill(t["warRoom.vote.count"], {
            tag,
            n: vote.ballots,
            needed: vote.needed,
            when: at(vote.endsAt),
          })}
        </p>
      )}
      {vote?.mine ? (
        <p className="text-body-sm font-semibold">{t["warRoom.vote.mine"]}</p>
      ) : (
        <WarRoomButtons
          slug={slug}
          errors={errorsOf(t)}
          notNow={t["warRoom.notNow"]}
          removed={t["warRoom.vote.removed"]}
          buttons={[
            {
              label: fill(t["warRoom.vote.go"], { tag }),
              body: { action: "vote", room: room.id, target: a.unionId },
              ask: fill(t["warRoom.vote.ask"], { tag }),
            },
          ]}
        />
      )}
    </li>
  );
}

/** Hidden while the alliance is alone; "nobody can be removed" with two in; else the rule, a vote open on the
 * viewer's own alliance (it sees it, D187), and a row per other alliance. */
function Votes(props: Props & { at: (d: Date) => string }) {
  const { room, t, at } = props;
  if (room.accepted.length < 2) return null;
  const onYou = room.votes.find((v) => v.target.own);
  return (
    <Section id="war-room-vote" head={t["warRoom.vote.head"]}>
      <p className="mt-2 max-w-prose text-body-sm">
        {room.canVote ? t["warRoom.vote.rule"] : t["warRoom.vote.two"]}
      </p>
      {onYou && (
        <p className="mt-2 border-l-4 border-seal pl-3 font-semibold">
          {fill(t["warRoom.vote.onYou"], {
            n: onYou.ballots,
            needed: onYou.needed,
            when: at(onYou.endsAt),
          })}
        </p>
      )}
      {room.canVote && (
        <ul className="mt-2">
          {room.accepted
            .filter((a) => !a.own)
            .map((a) => (
              <VoteRow key={a.unionId} {...props} a={a} />
            ))}
        </ul>
      )}
    </Section>
  );
}

function Leave({ room, slug, t }: Props) {
  return (
    <Section
      id="war-room-leave"
      head={t["warRoom.leave.head"]}
      className="mt-6 border-t border-rule pt-3"
    >
      <p className="mt-2 max-w-prose text-body-sm">{t["warRoom.leave.note"]}</p>
      <div className="mt-3">
        <WarRoomButtons
          slug={slug}
          errors={errorsOf(t)}
          notNow={t["warRoom.notNow"]}
          buttons={[
            {
              label: t["warRoom.leave.go"],
              body: { action: "leave", room: room.id },
              after: `/w/${slug}/war-room`,
              ask: t["warRoom.leave.ask"],
            },
          ]}
        />
      </div>
    </Section>
  );
}

/** Each accepted alliance's last known area as text, right under the map; then when the data is from. */
function Areas({ model, t }: { model: RoomMapModel; t: WorkspaceDictionary }) {
  return (
    <div className="mt-1">
      <ul>
        {model.areas.map((a) => (
          <li key={a.unionId} className={ROW}>
            <bdi className="font-semibold">{a.tag}</bdi>
            {a.own && <span className="text-ink/75"> · {t["warRoom.you"]}</span>}
            <span className="block text-body-sm tabular-nums">{a.line}</span>
          </li>
        ))}
      </ul>
      {model.at && <p className="mt-1 text-body-sm text-ink/75">{model.at}</p>}
    </div>
  );
}

/** The room's map, and the one way to show or hide the viewer's own members on it, with which it is now. */
function RoomMap({
  room,
  slug,
  t,
  model,
  members,
}: Props & { model: RoomMapModel; members: boolean }) {
  const here = `/w/${slug}/war-room/${room.id}`;
  return (
    <Section id="war-room-map" head={t["warRoom.map.head"]} className="mt-4">
      <p className="mt-1 max-w-prose text-body-sm">{t["warRoom.map.only"]}</p>
      <p className="mt-1 flex flex-wrap items-center gap-x-2 text-body-sm">
        <span className="font-semibold">
          {members ? t["warRoom.map.shown"] : t["warRoom.map.hidden"]}
        </span>
        <Link
          href={members ? here : `${here}?members=1`}
          scroll={false}
          prefetch={false}
          className={LINK}
        >
          {members ? t["warRoom.map.hide"] : t["warRoom.map.show"]}
        </Link>
      </p>
      <NowMapBody model={model.map} range={false} under={<Areas model={model} t={t} />} />
    </Section>
  );
}

export default async function WarRoomPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string; room: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!(await isOn("war-room"))) notFound();
  const { room: raw } = await params;
  if (!ROOM.test(raw)) notFound();
  const members = (await searchParams).members === "1";
  const { access, slug, t, language, zone, data, waiting } = await openRollCall(
    params,
    `war-room/${raw}`,
    async (db, access, _today, _language, zone) => {
      const now = new Date();
      // Each read checks on its own that the viewer's alliance has accepted the room.
      const [view, map] = await Promise.all([
        warRoomView(db, access, Number(raw), now),
        warRoomMap(db, access, Number(raw), now, zone, members),
      ]);
      return view && map && { view, map };
    },
    "insights",
  );
  if (!data) notFound();
  const room: RoomView = data.view;
  const props = { room, slug, t };
  const map = warRoomMapModel(data.map, room, { slug, t, language, zone });
  return (
    <SignedInFrame access={access} language={language} t={t} current="insights" waiting={waiting}>
      <div className="ph-no-capture">
        <a href={`/w/${slug}/war-room`} className={LINK}>
          {t["warRoom.back"]}
        </a>
        <PageHead title={<bdi>{roomName(room, t, language)}</bdi>} />
        <RoomMap {...props} model={map} members={members} />
        <Section id="war-room-cities" head={t["warRoom.cities.head"]}>
          <WarRoomCities {...props} language={language} zone={zone} />
        </Section>
        <Alliances {...props} />
        <Invite {...props} />
        <Votes {...props} at={dateWords(language, zone).at} />
        <Leave {...props} />
        <p className="mt-6 text-body-sm text-ink/75">{t["warRoom.kept"]}</p>
      </div>
    </SignedInFrame>
  );
}
