# refactor/1213-time-zones — one zone-conversion module

Issue #1213 (from the #946 inventory, `docs/handoff/docs-946-library-inventory.md`, draft 2).

## Built
- `lib/zone.ts` (61 lines, imports nothing from the project, client-safe): `wallClock(at, zone)`, `offsetMinutes(zone, at)`, `zonedToUtc(day, hhmm, zone)`, `isoDate(day)` and the `Day` / `WallClock` types, on `Intl.DateTimeFormat#formatToParts` with one cached formatter per zone.
- Removed the three copies: `lib/schedule.ts` `wallClock` + `zonedToUtc` + `Day` + `isoDate` (it built a new formatter on every call); `lib/calendar-time.ts` `partsIn` + `zoneOffset`; `lib/private/time-zones.ts` `offsetMinutes` (the `longOffset` parser).
- Callers now use `lib/zone`: `lib/schedule.ts`, `lib/calendar-time.ts` (`dayIn`, `clockIn`, `offsetLabel`), `lib/private/time-zones.ts`, `lib/private/insights-zones.ts`, `lib/private/usual-hours.ts`, `lib/private/members-list.ts`, `lib/private/fact-text.ts`, `app/(private)/_ui/TimeZonePicker.tsx`.
- ESLint: a zone that keeps `lib/zone.ts` free of project imports; `lib/schedule.ts` may import `lib/zone.ts` as well as the `Env` type.
- Characterisation tests, committed before the refactor (commit `2dec39a4`): `lib/zone.test.ts` (6 tests) and one test in `lib/private/time-zones.test.ts`.
- Size: the three files went from 849 to 758 lines (−91); with `lib/zone.ts` the production code is 819 lines (−30).

## Decisions
- `Intl`, not `Temporal`, inside the module. MDN browser-compat-data (`javascript/builtins/Temporal.json`, MDN page last modified 2026-11-25) gives `Temporal` on by default from Chrome/Edge 144, Firefox 139, Safari and Safari iOS 27.3, Node 26.0. Safari 27.3 is recent, so phones on older iOS lack it. Condition to switch: every browser the desk supports has `Temporal`. Then only `lib/zone.ts` changes (the header names the two Temporal calls), and the disambiguation pinned in `lib/zone.test.ts` must be kept. No dependency added (D172).
- The module's instant function is named `zonedToUtc` (the name `lib/schedule.ts` used), not `zonedInstant` as the issue's sketch suggested: `lib/calendar-time.ts` already exports a `zonedInstant(day: string, minute, zone): number` used across the desk, and two exports of the same name with different signatures would mislead.
- `offsetMinutes` is now the one offset function: `zoneOffset` (calendar) and `offsetMinutes` (time-zones) are gone, not re-exported.
- The weekday is computed from the date (`getUTCDay`) rather than parsed from the formatter's "short" weekday name; same result for every Gregorian date.

## Deviations
- The characterisation test in `lib/private/time-zones.test.ts` changed its import line only (`offsetMinutes` now comes from `../zone`); its body is the same as in `2dec39a4`.

## Verified
- Characterisation tests: 32 tests across `lib/zone.test.ts`, `lib/private/time-zones.test.ts`, `lib/schedule.test.ts` and `lib/private/calendar-time.test.ts` pass on `2dec39a4` (old code) and on the refactor.
- Deliberate breaks of `lib/zone.ts`, each restored (sha256 prefix `dc71b561547adda4` before and after):
  - off by one hour (`offsetMinutes` + 60): 20 of 32 tests fail.
  - daylight saving in the wrong direction (`offsetMinutes` returns `2 × standard − actual`): 4 of 32 fail (the spring and autumn change tests, the half-hour zones with DST, the time-zones offset test). The fixed UTC−2 server and the Origin of the Curse/KvK tests pass, as they should: a fixed zone has no DST.
- Old against new over every IANA zone: a throwaway script (not committed) ran copies of the old `schedule.ts`, `calendar-time.ts` and the old `offsetMinutes` beside the new code. It covered 423 zones (every `Intl.supportedValuesOf("timeZone")` plus Etc/GMT+2, UTC, Etc/GMT-14, Etc/GMT+12) from 2025-12-01 to 2027-02-01. It checked instants every 5 h 17 min 23 s (offsets from both old functions, `dayIn`, `clockIn`, `offsetLabel`, server day, weekday and minute), every day at 00:00, 00:30, 01:00, 01:30, 02:00, 02:30, 03:00 and 23:59 (`serverInstant`), and the whole schedule (events, windows, KvK, daily read, quota and rehearsal slots, `windowFightAt`) every 7 h 11 min in Etc/GMT+2, New York, Sydney and Kathmandu. Result: 6,369,320 checks, 0 differences.
- `pnpm vitest related --run` on the changed files (through heavy.sh): exit 0, 375 files, 2719 tests passed, 23 skipped.
- `pnpm check`: exit 0 (through heavy.sh): 579 test files passed, 5 skipped; 3951 tests passed, 27 skipped; drift and i18n checks clean.
- e2e: `e2e/public.spec.ts`, `e2e/desk-calendar.spec.ts` and `e2e/desk.spec.ts` (which holds the Roll call flow) on phone and wide, production build, local Postgres with password auth: exit 0, 68 passed, 2 skipped. The Calendar and Roll call tests passed on both widths.
- Adversarial time-correctness review: PASS WITH NOTES from a separate reviewer agent. It compared old and new code on about 1.63M instants (2025 to 2027, every zone, with seconds) and on 10,272 wall times on every DST-change day of 2026 and 2027 in 20 awkward zones (Lord_Howe, Chatham, Troll, Casablanca, Santiago, Dublin, Apia, Tehran and others): 0 differences. An invalid zone, a NaN input, "24:00", seconds in `hhmm`, "UTC" and midnight with h23 behave the same as before. Its notes are under Open issues.

## Open issues
- Pre-existing, unchanged by this PR (pinned in `lib/zone.test.ts`): a wall time skipped or repeated by a DST change resolves by the sign of the zone's offset. West of UTC a skipped time lands an hour early (New York 2026-03-08 02:30 → 01:30 EST) and a repeated time takes the first instant. East of UTC a skipped time lands an hour late (London 2026-03-29 01:30 → 02:30 BST, Sydney 02:30 → 03:30) and a repeated time takes the second. `Temporal`'s default ("compatible") moves a skipped time forward and takes the first of a repeated one. The server zone (Etc/GMT+2) has no DST, so events and reads are not affected; only a desk time typed in a viewer's DST zone during the change hour is. Moving to `Temporal` would change these outputs, and the tests would show it.

- Reviewer notes, unreachable by any caller: (1) before about 1914 (local mean time with seconds), the picker's offset now drops seconds as the calendar's always did (Sao Paulo 1900: −187, was −186); (2) years 0–99: `Date.UTC` reads them as 19xx, so the weekday and the picker's offset differ from before (the old schedule and calendar offsets had the same flaw). The picker and fact-text pass `now`, and the schedule starts in 2026.
- A fourth copy, not in this issue's scope: `app/(private)/w/[slug]/thefts/page.tsx` (lines 31–38) builds its own day and h23 time formatters in a zone, repeating `dayIn` and `clockIn`. A follow-up should move it to `lib/calendar-time` / `lib/zone`.

## Docs corrected (Docs stay true)
- `docs/ARCHITECTURE.md`: `lib/zone` listed among the pure modules that import nothing; `lib/schedule` may import `lib/zone`; the enforcement table updated to match `eslint.config.mjs`.
- `docs/decisions/D153-insights-time-zones-card.md`: dated amendment 2026-12-04 (`zoneOffset` is now `offsetMinutes` in `lib/zone.ts`).
- `docs/handoff/11f-member-facts.md`: dated note 2026-12-04 (`offsetMinutes` moved to `lib/zone.ts`).

## Next
- Follow-up (not done here): decide the skipped/repeated wall-time rule (above) before or with the `Temporal` switch.
- Follow-up: switch `lib/zone.ts` to `Temporal` once the supported browsers all ship it.
- Follow-up: move the thefts page's own zone formatters onto `lib/zone` (above).

What was missing from the task prompt? Nothing blocking; the issue's suggested name `zonedInstant` collides with an existing calendar export, so the module uses `zonedToUtc`.

Note 2026-12-05 (issue #1219): the skipped and repeated wall-time rule under Open issues is decided by D186 ("compatible", as `Temporal`), and the thefts page's formatters now use `dayIn` and `timeIn` in `lib/calendar-time.ts`. Both follow-ups under Next are done; the `Temporal` switch remains.

PR: (added by the orchestrator)
