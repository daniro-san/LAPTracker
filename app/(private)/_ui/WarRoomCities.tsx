// The war room's city split (issue 1029, D187 decision 6, PR 3) as text under the room's map: every planned
// city, contested first and then in the game's City List order (by level, never by alliance: no count, table
// or ranking, D75), each "planned for [TAG]", or "contested" with every tag side by side and a line on
// agreeing it; the viewer's own alliance's flags of the
// game's rules (more than CITY_LIMIT cities, no Lv1 city, a city that borders none of its others where the
// borders are measured), never a block; a "Take off our plan" on its own cities; and "Plan this city". The
// buttons sit in `data-write`, so a read-only seat sees the plan without them. With a city planned, the plan
// can be saved as a picture for Discord (PR 5, WarRoomPng.tsx): tags and cities only.
import { CITIES, CITY_LIMIT } from "@/config/kvk-cities";
import type { WorkspaceDictionary, WorkspaceLanguage } from "@/lib/private/dictionary";
import { alliancesText, type RoomView } from "@/lib/private/war-room";
import type { City } from "@/lib/private/war-room-cities";
import { fill } from "@/lib/words";

import { roomPngOf } from "./war-room-png-data";
import { errorsOf, ROW } from "./war-room-words";
import { WarRoomButtons, WarRoomCityPick } from "./WarRoomActions";
import { WarRoomPng } from "./WarRoomPng";

type Props = { room: RoomView; slug: string; t: WorkspaceDictionary; language: WorkspaceLanguage };

const cityText = (c: City, t: WorkspaceDictionary) =>
  fill(t["warRoom.cities.city"], { level: c.level, x: c.x, y: c.y });

/** The viewer's own alliance's flags, in neutral words, with the note that nothing is blocked. */
function Flags({ room, t }: Pick<Props, "room" | "t">) {
  const { over, noFirst, apart } = room.flags;
  const lines = [
    ...(over ? [fill(t["warRoom.cities.flag.over"], { limit: CITY_LIMIT })] : []),
    ...(noFirst ? [t["warRoom.cities.flag.first"]] : []),
    ...apart.map((c) => fill(t["warRoom.cities.flag.apart"], { city: cityText(c, t) })),
  ];
  if (lines.length === 0) return null;
  return (
    <div data-city-flags="" className="mt-3 max-w-prose border-l-4 border-ink/40 pl-3">
      <ul className="list-disc ps-4">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <p className="mt-1 text-body-sm text-ink/75">{t["warRoom.cities.flag.note"]}</p>
    </div>
  );
}

/** The cities the viewer's alliance does not plan yet, by level, each with who else plans it. */
function groupsOf({ room, t, language }: Props) {
  const planned = new Map(room.cities.map((c) => [`${c.x},${c.y}`, c]));
  const levels = [...new Set(CITIES.map((c) => c.level))];
  return levels.map((level) => ({
    label: fill(t["warRoom.cities.level"], { level }),
    choices: CITIES.filter((c) => c.level === level && !planned.get(`${c.x},${c.y}`)?.mine).map(
      (c) => {
        const by = planned.get(`${c.x},${c.y}`)?.by ?? [];
        const city = cityText(c, t);
        return {
          value: `${c.x},${c.y}`,
          label: by.length
            ? fill(t["warRoom.cities.option"], { city, tags: alliancesText(by, language) })
            : city,
        };
      },
    ),
  }));
}

export function WarRoomCities(props: Props & { zone: string }) {
  const { room, slug, t, language } = props;
  return (
    <>
      <p className="mt-1 max-w-prose text-body-sm">{t["warRoom.cities.lead"]}</p>
      <Flags room={room} t={t} />
      {room.cities.some((c) => c.contested) && (
        <p className="mt-2 max-w-prose text-body-sm">{t["warRoom.cities.talk"]}</p>
      )}
      {room.cities.length === 0 ? (
        <p className="mt-2">{t["warRoom.cities.none"]}</p>
      ) : (
        <ul className="mt-2">
          {room.cities.map((c) => {
            const tags = alliancesText(c.by, language);
            return (
              <li
                key={`${c.x},${c.y}`}
                data-planned-city={c.contested ? "contested" : "planned"}
                className={`${ROW} sm:flex sm:items-center sm:gap-4 ${c.contested ? "border-l-4 border-l-seal pl-3" : ""}`}
              >
                <div className="sm:flex-1">
                  <span className="font-semibold tabular-nums">{cityText(c, t)}</span>
                  <span className={`block text-body-sm ${c.contested ? "font-semibold" : ""}`}>
                    {fill(t[c.contested ? "warRoom.cities.contested" : "warRoom.cities.for"], {
                      tags,
                    })}
                  </span>
                </div>
                {c.mine && (
                  <div className="mt-1 sm:mt-0">
                    <WarRoomButtons
                      slug={slug}
                      errors={errorsOf(t)}
                      notNow={t["warRoom.notNow"]}
                      buttons={[
                        {
                          label: t["warRoom.cities.drop"],
                          body: { action: "pick", room: room.id, x: c.x, y: c.y, on: false },
                          ask: fill(t["warRoom.cities.dropAsk"], { city: cityText(c, t) }),
                        },
                      ]}
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {room.cities.length > 0 && (
        <WarRoomPng
          png={roomPngOf(room, t, language)}
          file={`war-room-${room.id}-cities`}
          language={language}
          zone={props.zone}
          words={{ go: t["warRoom.png.export"], hint: t["warRoom.png.hint"] }}
        />
      )}
      <WarRoomCityPick
        slug={slug}
        room={room.id}
        groups={groupsOf(props)}
        words={{
          pick: t["warRoom.cities.pick"],
          choose: t["warRoom.cities.choose"],
          go: t["warRoom.cities.go"],
        }}
        errors={errorsOf(t)}
      />
    </>
  );
}
