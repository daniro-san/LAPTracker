## D186 — A wall time skipped or repeated by a daylight-saving change resolves as Temporal's "compatible": a skipped time moves forward by the gap, a repeated time takes the earlier instant, in every zone (2026-12-05, build agent for the orchestrator, issue #1219; amends the issue 1213 module `lib/zone.ts`)

Why: `lib/zone.ts` `zonedToUtc` turns a day and a wall time in an IANA zone into an instant. On Intl it resolved the two daylight-saving cases by the sign of the zone's offset, which nobody chose (docs/handoff/refactor-1213-time-zones.md, Open issues):

- a skipped time (the spring change) landed an hour early west of UTC (New York 2026-03-08 02:30 → 01:30 EST) and an hour late east of UTC (Sydney 2026-10-04 02:30 → 03:30 AEDT);
- a repeated time (the autumn change) took the first instant west of UTC and the second east of UTC (London 2026-10-25 01:30 → 01:30 GMT).

`lib/zone.ts` is to move to `Temporal` once every supported browser has it (Chrome/Edge 144+, Firefox 139+, Safari 27.3+, Node 26; MDN browser-compat-data as cited in the 1213 handoff). `Temporal.PlainDateTime#toZonedDateTime` defaults to `disambiguation: "compatible"`.

**Options compared.**

- **Keep the sign-dependent rule.** Dropped. The same typed time resolves in opposite directions in New York and Sydney, and `Temporal` has no option that reproduces it, so the switch would need custom code around `Temporal` or would change the outputs then.
- **Reject a skipped or repeated time** (`"reject"`). Dropped. The desk would need an error message and a second form round for two hours a year, and the schedule (`lib/schedule.ts`) would throw on a server zone with daylight saving.
- **"earlier" or "later" everywhere.** Dropped. "earlier" moves a skipped 02:30 back to 01:30, before the time typed; "later" picks the second 01:30 of a repeated hour, so a reminder set for it comes an hour after the first 01:30 the clock showed.
- **"compatible" everywhere.** Chosen.

**The rule.**

- A skipped wall time moves forward by the length of the gap: the offset in force before the change applies (New York 2026-03-08 02:30 → 03:30 EDT, 07:30 UTC; Sydney 2026-10-04 02:30 → 03:30 AEDT; Lord Howe's half-hour gap moves 02:15 to 02:45).
- A repeated wall time takes the earlier of its two instants (London 2026-10-25 01:30 → 01:30 BST, 00:30 UTC; Sydney 2026-04-05 02:30 → 02:30 AEDT, 2026-04-04 15:30 UTC).
- Every other wall time is unchanged.
- It is the default of `Temporal`, of `java.time` (`ZonedDateTime.of`) and of RFC 5545 §3.3.5 for calendar times, so a person sees the time the clock reads right after the gap, and the first of a repeated hour.

**Where it applies.** `zonedToUtc` implements it now on Intl, with `Temporal`'s own method: the offsets one day before and one day after the wall time are the candidates; the earlier instant that reads the wall time wins; when none does, the offset before the change applies. The switch to `Temporal` then changes no output. `lib/zone.test.ts` pins the cases above.

**Effect today.** None on what the site shows. Every wall time the code converts is in the server zone (`SERVER_TZ`, `Etc/GMT+2`), which has no daylight saving: events, reads, the calendar, the roll call and the thefts form. The rule matters only for a server configured in a zone with daylight saving, or for a future wall time typed in a viewer's own zone.

**Evidence.** A throwaway script (not committed) compared the new `zonedToUtc` with Node 26's `Temporal.PlainDateTime#toZonedDateTime` (default `"compatible"`) over 420 zones (every `Intl.supportedValuesOf("timeZone")`, `Etc/GMT+2`, `UTC`), every day from 2025-12-01 to 2027-01-31: every 15 minutes on days with an offset change, every 3 hours on the others. 1,502,832 wall times, 0 differences from `Temporal`. Against the old code, 530 differed, all on offset-change days and none on other days.
