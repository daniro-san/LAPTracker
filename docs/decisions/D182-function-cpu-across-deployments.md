## D182 — Function CPU: badges are static files made at build, drawn photos outlive a deployment, cold idle routes load less (2026-12-03, build agent for the orchestrator; perf/vercel-cpu)

Why: the project passed Vercel's fair-use Active CPU on Hobby and moved to Pro; the owner wants it not to happen again. Vercel Observability, function Active CPU, 2026-11-26 to 2026-12-03: about 2,400 s in all. Per route, CPU and invocations in that window:

| Route               | CPU (s) | Invocations | CPU per invocation |
| ------------------- | ------- | ----------- | ------------------ |
| `/img/badge/[id]`   | 404     | 776         | 520 ms             |
| `/api/tick`         | 314     | 690         | 456 ms             |
| `/ingest/[...path]` | 234     | 8,447       | 28 ms              |
| `/img/avatar/[uid]` | 181     | 1,886       | 96 ms              |

**What caused it.** Vercel's CDN cache key includes the deployment's URL ("Since each deployment has a different cache key…", vercel.com/docs/caching/cdn-cache/purge, read 2026-12-03). Production had 29 deployments in that week. A function's answer, `s-maxage` of a year included, is cached for one deployment only: after each release every badge and photo went back to its route, in each CDN region that asked. 776 badge invocations ÷ 29 deployments ≈ 27: the ten badges in two or three regions. Those requests land on cold instances, and the cost is mostly start-up: locally, the first `next/og` redraw in a process costs about 100 ms CPU and the module about 20 ms, against about 5 ms for each later redraw (Apple silicon; Vercel's CPUs are slower). Static files and Next's data cache (`unstable_cache`) are not keyed by deployment: "Cached data persists across deployments" (vercel.com/docs/runtime-cache/data-cache).

**Decisions.**

1. **Badges are static files made at build time, never committed.** `pnpm build` (Vercel's build command runs it) first runs `scripts/badges.ts`. It fetches the ten presets (101–110) from the tracker site with one plain GET each (our User-Agent; static files, no API quota) and redraws them at 80 × 80 with the route's own pipeline (`app/img/badge.ts` `drawBadge`, shared with the route). It writes them to `public/img/badge/<id>.png`, which is gitignored: the game's art is not redistributed from the repository (orchestrator review, 2026-12-03). `next.config.ts` rewrites `/img/badge/<id>` onto the file, only for the ids whose file that build made (`lib/badges.ts` `badgeRewrite`). `BADGE_CACHE` (a year, immutable) goes on those addresses only. On the others the route sets its own: a year on a badge, 5 minutes on a 404 (D22), so a fetch that fails once is never kept for a year. The first version put the year on every preset address, and the e2e check caught a 404 kept for a year. No function runs for a built badge.

   Fallback: a badge the script cannot fetch is skipped with one line and the build goes on. A stale file from an earlier build is deleted first, so it never stands in. Its address is not rewritten, and the route `app/img/badge/[id]` draws it on request, as before D182. So a badge always renders when the tracker answers. The address does not change, so pages, link previews and Discord's cached cards keep working (D22). Locally the script took about 3.5 s for the ten. With the host unreachable it wrote none and exited 0. Vercel's build machines were not tested from here; the production functions fetch the same host. `/img/desk/[slug]` still fetches a badge for a desk that picked one as its icon (`badgeSource`), at its own sizes (192, 512).

2. **Drawn photos are kept in Next's data cache** (`lib/image-cache.ts`, `AppContext.imageCache`). `/img/avatar/[uid]` still looks the photo up in our rows on each call. The fetched and redrawn picture is kept under `avatar:<sha256 of the photo URL>`, drawn again in the background after a day (the CDN's own day, `AVATAR_CACHE`). A new photo has a new URL, so it is a new key. A failed fetch throws inside the cached function, so nothing is kept and the next request tries again. `next/og` is imported on the first redraw (`app/img/resize.tsx`), so an instance that only serves kept photos never loads the renderer. Other options weighed (D172):
   - Vercel Runtime Cache through `getCache` needs `@vercel/functions`, a new dependency, for what `unstable_cache` already does in Next. Next 16's `use cache: remote` needs Cache Components, and its entries are scoped to a build, which defeats the purpose.
   - Vercel Image Optimization with the upstream URL puts that URL in the page (`/_next/image?url=…`), which D22 forbids. With our own route as its source, the optimizer still calls the route on each of its misses and adds transformation charges.
   - A longer `s-maxage` or `stale-while-revalidate` does not survive a deployment, because the key changes.
   - Blob storage keyed by uid would work, but it is a new store, a token and a cleanup job for a few thousand small PNGs that the data cache already holds.
3. **An idle tick loads less.** `/api/tick` already answers an idle tick before any query (D141). Its work modules (`lib/tick`, the squads, push, posts and kills-check jobs) are now imported only once the gate opens. The cron schedule is unchanged, because the reading times depend on it.
4. **`/ingest` stays a function; it loads less.** A Vercel external rewrite runs no function, but it cannot keep D77's privacy, for three reasons:
   - Vercel adds the visitor's address to every external rewrite (`x-real-ip`, `x-forwarded-for`: vercel.com/docs/routing/rewrites, "Identifying the visitor at your origin"). D77 and D115 send it only on a cookieless page load's event paths.
   - A rewrite forwards the request's cookies. `vercel.json` `routes` transforms can delete request headers, but the docs do not say whether that removes the visitor headers Vercel itself adds, and only a deployment could show it.
   - A rewrite has no method allow-list and no 1 MB body cap.

   A next.config rewrite forwards every header (D77). So the proxy stays, and `clientIp` moves to `lib/client-ip.ts`: `/ingest` no longer imports `lib/auth`, which brought the app context, the notifier, drizzle and the schema into every cold `/ingest` instance. The event volume is unchanged: PostHog's numbers are the owner's.

5. **Public pages: reported only, unchanged.** Every page renders per request, because the root layout reads proxy.ts's per-request CSP nonce (`app/layout.tsx`, plan §12.3). A page answer carries a unique nonce, so the CDN cannot share it. Caching pages would need a CSP without a per-request nonce, which is a security decision. The shared reads behind them (D143) put `VERCEL_DEPLOYMENT_ID` in their key, so each deployment starts them empty too. A version number in place of the deployment id would keep them across releases, but the shape check D143 relies on would have to move to that number. Both are follow-ups.

**Costs this adds.** Data cache reads and writes are billed in 8 KB units. A kept photo is about 8–15 KB (112 × 112 PNG), so one or two units a read. On Hobby and Pro the data cache is shared by the team's projects. Each build makes ten GETs to the tracker site's static files.

**Privacy.**

- The image cache's key is a SHA-256 of the photo URL, never the URL. Next logs `revalidating cache with key: <key>` when a background redraw fails, and Vercel's dashboard lists entries by key.
- The cached value is the picture `/img/avatar/[uid]` already serves publicly through the CDN.
- `lib/images.ts` still logs a failed fetch with the uid and the status, never the URL (D22, issue 126).
- No roster field other than the photo is read.
- `/ingest` forwards exactly what it forwarded before; only the module it imports `clientIp` from changed.

**Measured** (local production build, first request to each route on a fresh `next start`, CPU of the server process, 10 ms resolution, three runs each; before = origin/dev at b5ab944f): see the handoff, docs/handoff/perf-vercel-cpu.md.
