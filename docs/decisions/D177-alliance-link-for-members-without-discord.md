## D177 — The alliance link: a read-only board page for members without Discord, an allow-list of the week's events and the notices (2026-11-30, owner decision on issue 1054; build agent)

Why: some alliances have members who do not use Discord, so they cannot sign in to the members' board (D105). Discord gives the board a verified identity, access that ends when someone leaves the server, and roles with no list to keep. A shared link has none of these, so what it may show depends on how much harm a leak does. The owner decided on issue 1054 (2026-11-30): Discord stays the main way in, with the full board; an alliance link shows the low-risk part only; a personal link per player (D142's approved link with an expiry and a revoke) is later, only if alliances ask.

**The allow-list.** The link's page, `/w/[slug]/link?k=<secret>`, shows only:

1. this week's Calendar entries officers marked "Members can see this", as the board shows them (kind, title, time, notes, link; `BoardEntry`);
2. the notices marked "Show to members" whose end day has not passed, as the board shows them (title, end day, text per language; `BoardNotice`), without their picture (`/img/notice/[id]` opens for a board session only).

These come from one read, `weekAndNotices` in `lib/private/board.ts`, which the board's `boardView` also uses; the page draws them with the board's own `Week` and `Notices` sections. `linkView` is the only read a `LinkAccess` opens. With the board turned off (D126) the link is not found; with notices off it shows none.

**Never on the link:** the map or any position; any personal figure (D76, D142, D163 fields); a member's own page (D142); the weekly thank-you card and its names (D114); Start here; anything else under `lib/private`. Anything new on the board stays off the link unless this decision is amended.

**The secret.** One active link per workspace (`alliance_links`, migration `0102_alliance_links`, primary key `workspace_id`). Officers make it, make a new one, or turn it off on Alliance settings → Alliance link (`POST /api/w/[slug]/alliance-link`, `requireWorkspace`, same origin, 30 changes per 15 minutes per workspace). The secret is 32 random bytes in base64url; only its sha256 is stored, so the link is shown once when it is made. A new link replaces the hash and turning it off empties it, in one write: the old link stops at once. The card shows whether a link works and when it was last made or turned off (`rotated_at`).

**The door.** `requireLink` (`lib/private/alliance-link.ts`) compares the secret's sha256 with the workspace's own stored hash through `secretEquals` (timingSafeEqual). Every wrong link (an unknown workspace, a turned-off link, another workspace's secret) counts one failure under the IP key `w:link:<ip>`; at 5 in 15 minutes (D73's limits) the IP is refused before any secret is compared, the right one too. Every refusal is the standard not-found page.

**No leak of the secret.** The secret is in the query string, which analytics drops (D77, `lib/analytics/sanitise.ts`). The page sends `Referrer-Policy: no-referrer` (header in `next.config.ts` and a meta tag) and `X-Robots-Tag: noindex, nofollow` with a robots meta. Like every `/w` page it is `Cache-Control: private, no-store` (proxy.ts), never in a shared cache. Logs carry a code and a count only (`w.link.bad_link`). `ws_action` `alliance_link` carries the action only. The hash is never downloaded (D125's list) and is deleted with the workspace.

**The guide.** The officers' how-to (`/w/[slug]/how-to`) has "Set up a Discord server for your alliance in 5 minutes" and how and when to use the link, saying it never shows the map or personal figures.
