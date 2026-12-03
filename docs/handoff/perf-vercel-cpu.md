# perf/vercel-cpu

Cut Vercel function Active CPU after the Hobby fair-use limit was reached (orchestrator task, 2026-12-03). Decision: [D182](../decisions/D182-function-cpu-across-deployments.md), with an amendment to D22.

## Built
- **Badges as static files made at build time** (changed after the panel's review: the game's art is not committed).
  - `scripts/badges.ts`: runs first in `pnpm build` (package.json), the build command Vercel uses. It makes one plain GET per preset and redraws each with the route's pipeline (`app/img/badge.ts` `drawBadge`, shared with the route), then writes `public/img/badge/<id>.png` (gitignored). A failed badge is skipped and the build goes on. A stale file from an earlier build is deleted first.
  - `lib/badges.ts`: the id range, `BADGE_CACHE`, `BADGE_PX`, and `badgeRewrite(root)`, which covers only the ids whose file exists.
  - `next.config.ts`: rewrites those ids onto their files, with the year-long immutable `Cache-Control` on them only. The route sets its own, so its 404 stays 5 minutes (D22). The first version put the year on every preset address; the e2e check caught the fallback's 404 coming back with a year's immutable cache.
  - `app/img/badge/[id]`: kept as the fallback for an id without a file; now a thin call to `drawBadge`.
  - `lib/images.ts` imports the range and cache from `lib/badges.ts`. `badgeSource` is unchanged.
- **Avatars kept across deployments.**
  - `lib/image-cache.ts`: `ImageCache` over `unstable_cache`, on `AppContext.imageCache`. `memoryImageCache()` is in `lib/app-context.test-helpers.ts`.
  - `/img/avatar/[uid]` keeps the fetched and redrawn photo under `avatar:<sha256(photo URL)>` for a day. A failed fetch throws inside the cached function, so nothing is kept.
  - `app/img/resize.tsx`: `resizedImage` returns the bytes, and `resizedResponse` wraps it for hero and desk. `next/og` is imported on first use.
- **Idle tick.** `app/api/tick/route.ts` imports `lib/tick` and the squads, push, posts and kills-check jobs only after `tickMayBeDue` says yes. No schedule changed.
- **/ingest.** `clientIp` moved to `lib/client-ip.ts`. `lib/analytics/ingest.ts`, `lib/auth.ts` and the seven other importers use it. The proxy no longer loads auth, the app context or the schema.
- Tests, one per behaviour:
  - `next.config.test.ts` (only built ids are rewritten and get the year-long header; a missing one keeps the route's own), `lib/badges.test.ts` (the fallback: only built ids are rewritten), `scripts/badges.test.ts` (a failed badge is skipped, a stale file dropped, the build not failed), `app/img/badge/[id]/route.test.ts` (restored from origin/dev, unchanged);
  - `app/img/avatar/[uid]/route.test.ts`: the cache test, plus the seeding moved into `beforeAll`;
  - `app/api/tick/idle-load.test.ts`;
  - `app/ingest/[...path]/route.test.ts`;
  - `e2e/public.spec.ts`: one request-level test. Each preset address is either the build's file (200, PNG, 80 px, a year immutable) or the route's answer (here a bodyless 404 kept 5 minutes, because the suite has no network), never Next's 404 page.
- Docs: D182 (first written as D181, renumbered because #1004 took D181), a D22 amendment, the decisions index.

## Decisions
- **Hypothesis confirmed from Vercel's docs, read 2026-12-03.** The CDN cache key includes the deployment URL (vercel.com/docs/caching/cdn-cache/purge, "Cache keys"). Next's data cache persists across deployments (vercel.com/docs/runtime-cache/data-cache). Production had 29 ready deployments from 2026-11-26 to 2026-12-03 (Vercel API). 776 badge invocations ÷ 29 ≈ 27 per deployment: ten badges in two or three CDN regions.
- **Per-invocation cost** (Vercel Observability, same week):
  - badge 520 ms (404 s / 776);
  - tick 456 ms (314 s / 690);
  - avatar 96 ms (181 s / 1,886);
  - ingest 28 ms (234 s / 8,447).

  Cold start dominates. Locally, the first `next/og` render in a process costs about 100–113 ms CPU, the `next/og` import about 20–27 ms, and a warm 80 px redraw about 5 ms.
- **Avatar options compared (D172).**
  - Runtime Cache `getCache` needs the new dependency `@vercel/functions`.
  - `use cache: remote` is build-scoped in Next 16 and needs Cache Components.
  - Image Optimization either puts the upstream URL in the page (D22) or still calls the route on its own misses.
  - A longer `s-maxage` or `stale-while-revalidate` dies with the deployment key.
  - Blob storage is a new store for what the data cache already does.
  - So: `unstable_cache`, already used by `lib/wake-cache.ts` and `lib/public-cache.ts`. Its key deliberately has no deployment id: surviving a release is the point.
- **/ingest stays a function.**
  - Vercel adds `x-real-ip` and `x-forwarded-for` to external rewrites (vercel.com/docs/routing/rewrites). D77 and D115 allow the IP only on cookieless event paths.
  - Cookies are forwarded. Transforms can delete request headers, but nothing documents that this removes the visitor headers Vercel adds.
  - A rewrite has no method allow-list and no body cap.

  The event volume is not changed: it is product analytics the owner reads.
- **Tick schedule unchanged.** The reading times depend on it. The idle path already makes no query (D141); what was left was module load on a cold instance.

## Deviations
- The first version committed the ten badge PNGs. The panel refused that (the game's art), so they are now made at build time. Vercel's build machines reaching the tracker host was not tested from here; the production functions fetch the same host, and when the build cannot, the route serves the badge as before.
- The local harness cannot show the avatar's saving at route level. Its database and the photo host are unreachable by design (no network, no upstream), so both before and after serve the placeholder. The saving is the redraw that a kept photo skips: measured separately above.

## Verified
- **Local production build, CPU of the `next start` process for the first request to each route on a fresh server.** 10 ms resolution, three runs each. Before = origin/dev b5ab944f; after = this branch. Scripts: `wt/_tools-cpu/measure.sh`, outside the repo.

  | Route (first request) | before (ms) | after (ms) |
  | --- | --- | --- |
  | `/img/badge/101` | 60, 70, 40 (404: upstream unreachable, so no redraw counted) | 0, 0, 10 (200, static file; first version, files present) |
  | `/img/avatar/1` | 50, 50, 60 | 60, 60, 50 (placeholder in both: no database) |
  | `/ingest/nope` | 20, 20, 20 | 10, 20, 10 |
  | `POST /api/tick` (idle path, database unreachable) | 90, 90, 90 | 60, 90, 70 |

  | Eager server chunks | before | after |
  | --- | --- | --- |
  | `/api/tick` | 99 chunks, 2.33 MB | 46 chunks, 0.97 MB |
  | `/ingest/[...path]` | 11 chunks, 324 KB | 7 chunks, 136 KB |
  | `/img/avatar/[uid]` | `@vercel/og` reached from the route's import | behind an async chunk (a 200-byte loader stub), loaded on the first redraw |
- **Expected weekly saving**, against the 2,400 s week:

  | Route | Saving | Basis |
  | --- | --- | --- |
  | badges | about 400 s | static files run no function |
  | avatars | about 90–120 s | kept photos skip the cold redraw, the larger part of the 96 ms average; the database lookup remains |
  | tick | about 30–60 s | 58 % fewer bytes loaded; the local first request is about 20 % lower |
  | ingest | about 20–60 s | 58 % fewer bytes on each cold start |

  Total about 540–640 s, roughly a quarter. Only the badge figure is near certain. Re-measure in Observability after a week with releases.
- **Deliberate breaks, each restored and hash-checked:**
  - badge id range widened to 111: `next.config.test.ts` fails;
  - avatar keyed by the raw URL: the avatar cache test fails;
  - static `import "@/lib/tick"` in the tick route: `idle-load.test.ts` fails with `['tick']`;
  - `/ingest` importing `clientIp` from `lib/auth`: the ingest test fails with `['auth', 'schema']`.
- **Final checks on the squashed branch**, through `orchestrator-tools/heavy.sh`:

  | Check | Exit | Result |
  | --- | --- | --- |
  | `pnpm vitest related --run` (29 changed files) | 0 | 207 files passed, 3 skipped; 1,656 tests |
  | `pnpm check` | 0 | 568 files passed, 5 skipped; 3,912 tests |
  | `e2e/public.spec.ts`, phone and wide | 0 | 54 passed |

  Before the e2e build, `scripts/badges.ts` wrote the ten badges ("badges: 10 written", real GETs), and 105 was removed. On that build:
  - `/img/badge/101`: 200, `image/png`, 7,859 bytes, a year immutable (the file).
  - `/img/badge/105`: 404 with `public, max-age=300` (the route; it could not fetch in the no-network suite and logged `image.fetch_failed`).
  - `/img/badge/111`: 404, 5 minutes.
- **Branch history:** squashed after the review. `git log -p origin/dev..HEAD -- public/img/badge` prints nothing.
- **More deliberate breaks** (each restored and hash-checked):
  - the rewrite ignoring whether a file exists: `lib/badges.test.ts` fails;
  - the script throwing on a failed badge: `scripts/badges.test.ts` fails;
  - the year-long header on every preset id: `next.config.test.ts` fails;
  - `imageCache` removed from the fence regex: the fence case fails.


## Open issues
- **Owner, after release:**
  - The build log should show `badges: 10 written`. Any id listed as "served by the route" means the build could not fetch it.
  - Vercel Observability → Functions: `/img/badge/[id]` should drop to near zero, and `/img/avatar/[uid]` CPU per invocation should drop.
  - Observability → Runtime Cache: the `img` entries appear, keyed by hash.
  - No Vercel setting is needed.
- **Independent adversarial review** (a separate reviewer agent, read-only, 2026-12-03): **approve with fixes**.
  - A, avatar cache key: PASS. Only the SHA-256 reaches the key, Next's logs and the dashboard; the value is the public picture.
  - B, `unstable_cache` scope: PASS. Nothing under app/(private), lib/private or lib/repo reaches it. Hardening applied: the issue-471 fence now also refuses `imageCache`, with a deliberate-break case.
  - C, `/ingest` headers: PASS, unchanged.
  - D, build-time fetch: CONCERN, fixed.
    - The first commit's PNGs were squashed out of the branch history.
    - An unusable `LAP_SITE_BASE_URL` now still removes the earlier files.
    - The `badgeSource` comment is corrected.
  - E, staleness: FAIL at first (the fallback's 404 got a year's immutable cache), PASS after 7d401912.
- **Known changes, accepted:**
  - If the photo host deletes a file while its URL stays in the roster, the kept photo keeps showing. It is redrawn once a day, but a failed redraw keeps the old picture (Next serves the stale entry). Before, the placeholder came back once the CDN's copy expired.
  - A badge or photo the redraw cannot shrink, or cannot decode, is kept in its original format. For a badge that means a file named `.png` that may hold another raster type; the route did the same with its content type. Cosmetic: browsers read the bytes.
- A failed tick import now fails before the heartbeat row, so the D45 watcher alerts.

## Next
- Pages are dynamic by necessity: the root layout reads the per-request CSP nonce. HTML cannot be CDN-cached without a nonce-free CSP. That is a security decision.
- The D143 public reads key on `VERCEL_DEPLOYMENT_ID`, so every release empties them and wakes Neon. A shape version in the key would keep them across releases.
- `/img/hero/[id]` and `/img/desk/[slug]` also redraw on every CDN miss after a release. Hero ids are a fixed catalog; both could use `ctx.imageCache`.
- Middleware (`proxy.ts`) runs on every request, `/img/badge` included. Its CPU is a separate metric and was not looked at.
- Two copies of an import-graph walker live in `lib/public-cache.test.ts` and `lib/private/roster-fields.test.ts`. They could share a test helper.

What was missing from the task prompt? Whether the game's badge art could be committed (the panel said no), and the expected release cadence after the Pro upgrade, which decides how much the per-deployment cache matters.

PR: (added by the orchestrator)
