"use client";
// The war room's "Save the city plan as a picture" (issue 1029, D187 PR 5): the room's city plan as one PNG,
// drawn in the officer's browser at the tap (war-room-png.ts) with the day and time it is made on the server's
// clock (ST). Like the plan's Export PNG, it sits in `data-write`: a read-only seat sees no button (D181).
import { buttonClass } from "@/lib/brand/components/Button";
import { dateWords } from "@/lib/date-words";
import { fill } from "@/lib/words";

import { exportRoomPng } from "./war-room-png";
import type { RoomPng } from "./war-room-png-data";

export function WarRoomPng(props: {
  png: RoomPng;
  file: string;
  language: string;
  zone: string;
  words: { go: string; hint: string };
}) {
  const save = () => {
    const now = new Date();
    const when = dateWords(props.language, props.zone);
    const date = fill(props.png.words.date, { date: when.withYear(now), time: when.time(now) });
    exportRoomPng(props.png, date, props.file);
  };
  return (
    <div data-write className="mt-4">
      <button type="button" className={buttonClass("secondary")} onClick={save}>
        {props.words.go}
      </button>
      <p className="mt-1 max-w-prose text-body-sm">{props.words.hint}</p>
    </div>
  );
}
