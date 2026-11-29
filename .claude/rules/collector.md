---
paths:
  - "lib/collector.ts"
  - "lib/compute.ts"
  - "lib/budget.ts"
  - "lib/sources/**"
---

# Collector, compute and sources

A change in these files ships with a test in the same commit. No exceptions; review rejects it otherwise.

Invariants (docs/IMPLEMENTATION_PLAN.md §3.4, §3.7, Phase 3, "Logging guarantees"). Reference each by name in a comment next to the code that enforces it, e.g. `// INVARIANT budget.reserve-for-after`.

- [ ] Alliances are addressed by `union_id`, never by tag. Members by `uid`.
- [ ] The first window 1 BEFORE that gets a non-empty list sets it on the event; a later window's BEFORE does so only if the event has no list and no alliance row (D160 amendment 2026-11-28c), and an AFTER or a sample never does; every later run, BEFORE re-runs included, uses `events.alliance_ids`, which never changes once set (`event.list-written-once`).
- [ ] Before a run: one `/v1/quota` call; abort unless `remaining >= requiredQuota(n)` (lib/budget.ts).
- [ ] `is_fresh = now - source_updated_at <= 20 min`. `now` is passed in (`Deps.now`); no `Date.now()` in lib/compute.ts.
- [ ] Any row with `is_fresh = false` makes the snapshot `partial`, never `complete`.
- [ ] `total_kills = sum(members.kills)`; board numbers never enter a delta. In the collector they are a cross-check; D133 also uses them to pick the tracked set and shows them, labelled "Ranks board", on /alliances and alliance pages.
- [ ] Retry only 502/503/504 (max 3, backoff + jitter, honour Retry-After). 429 aborts the run.
- [ ] Every upstream call (quota checks and retries included) counts toward `MAX_UPSTREAM_CALLS = 120`.
- [ ] A re-run fetches only alliances without a row for that snapshot. A re-run without force first drops the snapshot's failed rows (D62), so it reads those again; a forced re-run drops every row. A re-run with stale rows is refused until the caller passes `stale` (D63); `stale: true` also drops the stale rows.
- [ ] In an event with several windows, no run (first, retry or forced; from a tick or an admin) begins more than `SNAPSHOT_WINDOW_MIN` after its phase's stored due time (`event.no-late-run`, the owner's limits: D62 and D160 amendments 2026-11-29). The check is in the claim, before any answer that offers another run. Any change to re-runs keeps it.
- [ ] Every write of a Start or End goes through `claimedWrite` or checks the claim in its own statement (`run.claimed-writes-only`, D43 amendment 2026-11-28, which lists the exceptions). No `/v1` read starts after the deadline, counted from the claim.
- [ ] Adapters branch on `response.status`, never `statusText` (empty over HTTP/2 on Node 26).
- [ ] `User-Agent: laptracker/1.0 (+https://github.com/daniro-san/LAPTracker)` on every request.

`lib/sources/internal.ts` is unofficial and read-only: the ranks board (a cross-check, since D133 the daily tracked set and the public board numbers, and since D155 the KvK opponent's server: one successful read per (KvK, server), at most 3 attempts, from /admin only) and the `live: true` roster fallback. Never add a refresh call, never send Origin/Referer/cookies, never widen its use without an entry in docs/decisions/.

Errors are classes (`QuotaExhaustedError`, `NotFoundError`, `NotLiveError`, ...); callers match with `instanceof`, never on message text.
