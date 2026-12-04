# feat/1244-request-desk-link — request an Officers' Desk from an alliance's public page (issue #1244)

## Built

- **The link.** `app/_ui/RequestDeskLink.tsx`, under the head of `/alliances/<id>` (after the "as of", This KvK and daily-read lines). It reads "Leading this alliance? Request an Officers’ Desk, a free private page for its leadership →", is 44 px tall and opens `/w/request?alliance=<id>` (`prefetch={false}`). It shows for every alliance. The page reads nothing of requests or Desks.
- **The flag.** `request-desk-link` (D91) in `lib/flags.ts`, off by default. While it is off, the page draws nothing.
- **The pre-pick.** `pickedAlliance` in `lib/private/access-request.ts` keeps `?alliance=` only when it is digits and one of the form's own choices (`requestChoices`); otherwise the form keeps its first choice. `RequestForm` takes `picked`.
- **The per-alliance limit.** `hasRequestOnFile` in `lib/repo/alliance-invites.ts`. `submitRequest` refuses with code `pending` (409 from `POST /api/w/request`) while the alliance has a request that is waiting and was sent within `KEEP_MS` (30 days), or that was declined within `KEEP_MS`. An approved request does not block. The check runs after the per-address count and before the site's count.
- **The refusal line** `request.err.pending` in EN, PT-BR, FR and RU: "A request for this alliance was already sent. Ask your R5 and R4s who sent it, or try again later."
- **Public copy** `alliancePage.requestDesk` in all 17 public languages (translate-copy skill, one translator per language; ja redone on Sonnet, see Decisions). There is one glossary row per language where the translator added one.
- **Docs:** a dated amendment to D185 (the link, the flag, the limit and its window, the panel, what is accepted), and a dated amendment to D130 (its "no link to /w/request yet" line).

## Decisions

- **Window: 30 days, `KEEP_MS`.** This is the existing decline rule. A decided or unanswered request is kept 30 days, then purged (D130's amendment of 2026-11-20). So the rule is "while its row is still kept". No new constant or column. The 30-day bound is also in the query itself, so a stale row that the purge has not yet removed does not block (adversarial must-fix).
- **Approved does not block.** A second officer may ask when the first never used the link. Approving again cancels the earlier link (`createInvite`).
- **One message for waiting and declined.** It does not reveal a decline. Saying that a request exists tells about as much as `has_desk` already does.
- **Order of checks:** known alliance, then `has_desk`, then the address count (3 a day), then the per-alliance check, then the site count (30 a day). A probe costs one of the address's 3, and a refused try never uses up the site's 30.
- **Placement under the head** (option A): all three personas picked it. The owner asked for a text link, not a button.
- **Copy explains the Desk in the link** (the R4 persona did not know the name). The ja translation first used 盟主 (R5 only); it was redone with 運営 (the leadership).
- **Persona check before the build.** All three gave PASS with changes.
  - The new R4 on a 360 px phone asked for a short limit message without "owner" or "30 days". Applied.
  - The owner asked for a text link and kind wording. Applied. An analytics event for the link is a follow-up.
  - The adversarial reviewer asked for the KEEP_MS bound in the check (applied), the pre-pick parsing rules (applied), and documenting the race and the griefing case (in the D185 amendment).
- **Size:** S by CONTRIBUTING's rule. There is no new route, migration or decision number; there is an amendment. No `/tlc-spec-lean` was run.

## Deviations

- **The limit applies to the plain `/w/request` form too, not only to requests from the link.** It is the same endpoint, and the issue asks for a per-alliance limit.
- **Existing tests sent several requests for one alliance.** Those tests now approve each request before the next (`askAndApprove`), so they still count the address and site limits.

## Verified

- **`pnpm vitest related --run`** on the 14 changed code files, through heavy.sh: 321 files, 2395 tests passed, exit 0. This was the first commit. After the later two fixes, `RequestDeskLink.test.ts` was rerun and passed 2 of 2.
- **New tests, each failed once on a deliberate break, then restored with the hash checked:**
  - the limit check removed;
  - the declined window unbounded;
  - approved made to block;
  - the pick ignoring the choices;
  - the flag gate removed;
  - the alliance left out of the link.
- **`tsx scripts/i18n-check.ts`:** 17 public and 3 desk languages up to date.
- **A real type error was caught by `next build`:** `exactOptionalPropertyTypes` on `picked`. It was fixed.
- **Screenshots** in `wt/_shots/req1244/`:
  - `flag-off/` and `flag-on/`, the alliance page at 360 and 1280, light and dark;
  - `flag-on/request-picked-*` (the form with the alliance picked) and `flag-on/request-pending-*` (the refusal after another browser asked first);
  - `sbs/`, flag off | flag on.

  They come from a local production build on its own Postgres (password auth), seeded by the e2e global setup, with a temporary spec that was not committed. The link measured 44 px tall at both widths. The spec kept the first shot's wrapped arrow apart from its text at 360. That was fixed (one flex item) and reshot.
- **Design review** (a designer persona and a user persona, on the side-by-side images): both PASS, with no must-fix.
  - The designer found that turning the flag on changes only the new line; the content below moves down by its height, at both widths and in both themes. The link matches the site's other text links and does not compete with the data. The contrast is good in light and dark.
  - **Should-fix "shorten the link"** was not applied. The R4 personas, before and after the build, did not know what an Officers' Desk is, and they rely on "a free private page for its leadership".
  - **Should-fix "check the red refusal line's contrast in dark"** is the form's existing error style (`text-seal`), not changed here: a follow-up.
  - The user persona asked whether the picked alliance matches the page. The form shots use a different alliance on purpose ([NWA], one with no Desk). The pick itself is asserted in the spec (`select` value equals the link's id) and in the unit test.
- `pnpm check`: see the report (exit code given there).

## Open issues

- **A fake request holds an alliance for up to 30 days, and a decline of it holds the alliance 30 more.** The owner can still invite that alliance from /admin → New alliances.
- **Two requests for one alliance sent at the same instant can both pass the check** (no unique index). The result is a second row for the owner, and no access for anyone.

## Next

- An owner action on /admin that deletes a spam request without starting the 30-day hold (adversarial follow-up).
- A PostHog event for the link's click, or a `source` property on `ws_access_requested`, to see whether the flag is worth keeping (owner persona). This needs the tracking plan.
- Check the contrast of the form's red error line (`text-seal`) on the dark ground (designer should-fix; existing style).
- A partial unique index on `access_requests(union_id) where decision is null`, only if duplicate rows show up.
- The orchestrator: create `request-desk-link`, disabled, in PostHog project 741657.

What was missing from the task prompt? Nothing blocking. It did not say that `POST /api/w/request` was already rate-limited (3 a day per address, 30 a day for the site), or that the limit would change the plain form's behaviour too.

PR: (added by the orchestrator)
