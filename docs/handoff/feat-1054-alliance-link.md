# feat/1054-alliance-link — the alliance link and the officers' Discord guide (issue 1054, parts a and c)

## Built

- **D177**: `docs/decisions/D177-alliance-link-for-members-without-discord.md`. It records the allow-list as the only content the link may show.
- **Storage**: `alliance_links` (migration `drizzle/0102_alliance_links.sql`, from `pnpm db:generate`). One row per workspace, keyed by `workspace_id`, so at most one link is active. Columns: `token_hash` (sha256 of the secret; null while the link is off), `rotated_at`, `rotated_by`. The table is in D125's list (`lib/repo/workspace-data.ts`): never downloaded, deleted with the workspace.
- **Officer control**: Alliance settings → Alliance link (`app/(private)/_ui/AllianceLinkCard.tsx`), shown while the board feature is on. It says whether a link works and when it last changed. "Make a link" or "Make a new link" shows the new link once, with Copy. "Turn off" stops it. When a link is active, either action first asks a question that says the old link stops at once. The settings index has a row for it.
- **Route**: `POST /api/w/[slug]/alliance-link` `{action: "make" | "off"}`. It requires `requireWorkspace`, same origin and JSON. It allows 30 changes per 15 minutes per workspace, logs `ws_action` `alliance_link` (`save` or `delete`), and answers the path once.
- **The page**: `/w/[slug]/link?k=<secret>` (`app/(private)/w/[slug]/link/page.tsx`).
  - Door: `requireLink` in `lib/private/alliance-link.ts`. It computes the secret's sha256 and compares it with `secretEquals` (timingSafeEqual) against the workspace's own stored hash.
  - Rate limit: every wrong link counts under `w:link:<ip>`. At 5 in 15 minutes the IP is refused before any comparison.
  - Every refusal shows the standard not-found page.
  - Headers: `Referrer-Policy: no-referrer` and `X-Robots-Tag: noindex, nofollow` come from `next.config.ts`, plus the `referrer` and `robots` meta tags. `Cache-Control: private, no-store` comes from proxy.ts, as on every `/w` page.
- **Reuse**: `lib/private/board.ts` now has one read, `weekAndNotices`, which both `boardView` and the new `linkView` call. The notices switch (D126) moved into it from the board page. The link page draws the board's own `Week` and `Notices` sections.
- **Guide**: the officers' how-to (`/w/[slug]/how-to`) has two new sections:
  - "Set up a Discord server for your alliance in 5 minutes" (5 steps);
  - "The alliance link, for members without Discord": how and when to use it, that it never shows the map, positions or personal figures, and a link to the settings card.
- **Copy**: `lib/private/dictionary.alliance-link.ts` (English, 30 keys). PT-BR, FR and RU were written by the translate-copy flow (desk set, one translator per language) and stamped. FR and RU glossaries gained "Alliance link".

## Decisions

- **Allow-list**: the board's member-marked week and member-marked notices, nothing else. Left out: Start here (it is not named in the owner's list), the thanks card (it names members), and notice pictures (`/img/notice/[id]` opens for a board session only).
- **Secret in the query string**: analytics already drops query strings (`lib/analytics/sanitise.ts`). A path segment would have reached `$pathname`.
- **Rate-limit key**: `w:link:<ip>`, separate from the invite's `w:ip:`, so a wrong alliance link does not use up a new alliance's invite attempts, and the reverse.
- **Refusals**: a refused link answers 404, not 429, because a page cannot set the status. The lib returns `rate_limited` and the unit test checks it.
- **One-time display**: only the hash is kept, so the link is shown once. To get it again, an officer makes a new one, which stops the old one.

## Deviations

- The rotated or turned-off link is checked for 404 in the unit test, and once in the screenshot run (the old seeded secret answered 404 right after "Make a new link"). It is not in `isolation.spec.ts`, because rotating the seeded link there would change shared seed state for other tests.

## Verified

- `pnpm vitest related --run` on the changed files. Its first run surfaced 5 failures in registries (the tracking plan, the purge list, the member-session fixtures, the settings index), all fixed.
- `pnpm check` on the first commit: exit 0. 525 test files passed (5 skipped), 3,571 tests passed. Prettier, eslint, tsc, drift and i18n (desk: 3 languages up to date) are green.
- `playwright test e2e/isolation.spec.ts e2e/board.spec.ts --project=phone` on my own local Postgres 18 cluster: exit 0, 40 passed. This includes:
  - the new sweep "a's alliance link" (200, `private, no-store`, `leaksIn` empty with a link-path rule of no fields at all);
  - the new test "names no member and sends no Referer" (no member name, no `/board/me` or `/insights` link, the two headers, the meta tag, and the other workspace's secret answering 404 both ways).
- Deliberate breaks, one per rule. Each was restored, and each file's hash was checked afterwards:
  - a new link or Turn off keeps the old hash → "stops at once when replaced or turned off" fails;
  - the door reads another workspace's hash → "never opens another workspace with its secret" fails;
  - the IP limit is removed → "refuses an IP after 5 wrong links" fails;
  - `linkView` returns an extra key → "reads only the allow-list" fails;
  - the link page prints a seeded join date and tech figure → the e2e sweep fails with `a.joined_at` and `a.daily_tech`.
- Screenshots at 360 px, light and dark, in the orchestrator's scratchpad `alink-work/shots/`: the link page, the desk card, the card after a new link, the replace question, and the how-to guide.

## Open issues

- When the board feature is off, the link answers 404 and the card is hidden. The stored link is kept.
- Notice pictures are not on the link page. Adding them would need `/img/notice/[id]` to accept the link: amend D177 first.

## Next

- (b) of the decision, a personal link per player, comes later and only if alliances ask for it (issue 1054).
- Follow-up: the settings index has no row for the Language card (`DeskLanguageCard`). This was already true before this branch and is not changed here.

Docs corrected under "Docs stay true": `.claude/rules/private.md` (D177 item and source), `docs/decisions/D105-...` (dated amendment: the week and notices are also reachable through the link), `docs/decisions/README.md` (D177 entry), `docs/analytics/tracking-plan.md` (`alliance_link` row and changelog).

What was missing from the task prompt? Whether Start here belongs on the link. I left it off because the owner's list names notices, calendar and events only.

PR: (added by the orchestrator)
