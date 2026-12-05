// /w/[slug]/war-room (issue 1029, D187): the war rooms the alliance is in, each named by the other alliances
// in it with its waiting invites; the invites to the alliance, each with who invited it, who is in, Accept and
// Decline; then "Start a war room" with a first tracked alliance to invite. Behind the `war-room` flag (off:
// 404) and the Insights switch (D126); officers only (requireWorkspace, D71); a read-only seat sees the page
// without its buttons (`data-write`, D181). Alliances only, by tag: no member, place or centre. The whole page
// is outside session replay (`ph-no-capture`).
import { notFound } from "next/navigation";

import { PageHead } from "@/lib/brand/components/layout/PageHead";
import { isOn } from "@/lib/flags";
import type { WorkspaceDictionary } from "@/lib/private/dictionary";
import {
  allianceText,
  alliancesText,
  warRoomList,
  type RoomCard,
  type RoomInvite,
} from "@/lib/private/war-room";
import { fill, plural } from "@/lib/words";

import { SignedInFrame } from "../../../_ui/Frame";
import { openRollCall } from "../../../_ui/roll-call-page";
import { choiceText, errorsOf, LINK, roomName } from "../../../_ui/war-room-words";
import { WarRoomButtons, WarRoomPick } from "../../../_ui/WarRoomActions";

type Words = { slug: string; t: WorkspaceDictionary; language: string };

function Room({ room, slug, t, language }: Words & { room: RoomCard }) {
  const waiting = room.invited.length;
  return (
    <li className="border-t border-rule py-3 first:border-t-0">
      <a href={`/w/${slug}/war-room/${room.id}`} className={LINK}>
        <bdi>{roomName(room, t, language)}</bdi>
      </a>
      {waiting > 0 && (
        <p className="text-body-sm text-ink/75">
          {fill(
            plural(
              waiting,
              { one: t["warRoom.room.waiting.one"], other: t["warRoom.room.waiting.other"] },
              language,
            ),
            { n: waiting },
          )}
        </p>
      )}
    </li>
  );
}

function Invite({ invite, slug, t, language }: Words & { invite: RoomInvite }) {
  return (
    <li className="drawn-card px-4 py-3">
      <p className="font-semibold break-words">
        {fill(t["warRoom.invite.from"], { by: invite.by ? allianceText(invite.by) : "?" })}
      </p>
      <p className="mt-1 break-words">
        {fill(t["warRoom.invite.in"], { tags: alliancesText(invite.accepted, language) })}
      </p>
      {invite.invited.length > 0 && (
        <p className="mt-1 break-words">
          {fill(t["warRoom.invite.also"], { tags: alliancesText(invite.invited, language) })}
        </p>
      )}
      <p className="mt-1 text-body-sm text-ink/75">{t["warRoom.invite.note"]}</p>
      <div className="mt-3">
        <WarRoomButtons
          slug={slug}
          errors={errorsOf(t)}
          notNow={t["warRoom.notNow"]}
          buttons={[
            {
              label: t["warRoom.accept"],
              body: { action: "accept", room: invite.id },
              primary: true,
              after: `/w/${slug}/war-room/${invite.id}`,
            },
            {
              label: t["warRoom.decline"],
              body: { action: "decline", room: invite.id },
              ask: t["warRoom.decline.ask"],
            },
          ]}
        />
      </div>
    </li>
  );
}

export default async function WarRoomsPage({ params }: { params: Promise<{ slug: string }> }) {
  if (!(await isOn("war-room"))) notFound();
  const { access, slug, t, language, data, waiting } = await openRollCall(
    params,
    "war-room",
    (db, access) => warRoomList(db, access, new Date()),
    "insights",
  );
  const words = { slug, t, language };
  return (
    <SignedInFrame access={access} language={language} t={t} current="insights" waiting={waiting}>
      <div className="ph-no-capture">
        <PageHead title={t["warRoom.title"]} />
        <p className="mt-2 max-w-prose text-body-sm">{t["warRoom.lead"]}</p>
        {data.invites.length > 0 && (
          <section aria-labelledby="war-room-invites" className="mt-6">
            <h2 id="war-room-invites" className="font-subhead">
              {t["warRoom.invites.head"]}
            </h2>
            <ul className="mt-3 space-y-3">
              {data.invites.map((i) => (
                <Invite key={i.id} invite={i} {...words} />
              ))}
            </ul>
          </section>
        )}
        <section aria-labelledby="war-room-rooms" className="mt-6">
          <h2 id="war-room-rooms" className="font-subhead">
            {t["warRoom.rooms.head"]}
          </h2>
          {data.rooms.length === 0 ? (
            <p className="mt-2">{t["warRoom.none"]}</p>
          ) : (
            <ul className="mt-2">
              {data.rooms.map((r) => (
                <Room key={r.id} room={r} {...words} />
              ))}
            </ul>
          )}
        </section>
        <section aria-labelledby="war-room-start" className="mt-6 border-t border-rule pt-3">
          <h2 id="war-room-start" className="font-subhead">
            {t["warRoom.start.head"]}
          </h2>
          {data.choices.length === 0 ? (
            <p className="mt-2">{t["warRoom.start.none"]}</p>
          ) : (
            <WarRoomPick
              slug={slug}
              id="war-room-start-pick"
              room={null}
              choices={data.choices.map(choiceText)}
              words={{
                pick: t["warRoom.start.pick"],
                choose: t["warRoom.start.choose"],
                go: t["warRoom.start.go"],
                hint: t["warRoom.start.hint"],
              }}
              errors={errorsOf(t)}
            />
          )}
        </section>
        <p className="mt-6 text-body-sm text-ink/75">{t["warRoom.kept"]}</p>
      </div>
    </SignedInFrame>
  );
}
