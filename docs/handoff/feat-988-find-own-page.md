# feat/988-find-own-page — Members' board: make the member's own page easy to find (issue #988)

## Built
- The board's plain line "Your own page: …" is now a card under the lead and above the week (`app/(private)/_ui/BoardOwnPage.tsx`). Its h2 is "Your page" in label style in every state.
  - Approved link: the linked player's name, "Your progress, your week, your squads and where you're needed." and the primary button "Open your page".
  - Pending link: the existing waiting line (`me.pending`), with the name isolated (`isolate`), and a small text link "Wrong player? Pick again" (`me.pending.again`, panel decision) to `/w/[slug]/board/me`. There the existing "Pick another player" drops the pending link and shows the picker (MeLink's `drop`; covered by `me/route.test.ts`, drop then claim while pending).
  - No link: "Which player are you?" (`me.link.head`), "To open your own page, pick your player. An officer confirms it is you." and the button "Pick your player", which opens the existing picker on `/w/[slug]/board/me`.
  - An officer's preview shows the officer's own card the same way.
- `boardView` returns `own: OwnPage` (`lib/private/board.ts`), built from the session's own link only. `thankedName` now uses it, so the name is read once per board view.
- `linkedName` (`lib/private/me-link.ts`) is the one read of the linked player's name. It now reads one array slot of the newest usable roster (`ownName`) instead of the whole roster. The board and the Me page's pending line both use it.
- Copy in EN, PT-BR, FR and RU: `me.open` (new text), `me.go`, `me.pick`, `me.pick.go`, `me.pending.again`. Stamps updated.
- Tests: `app/(private)/_ui/BoardOwnPage.test.ts`, three tests, one per state.

## Decisions
- Every link in the card is the fixed `/w/[slug]/board/me`. That page reads the session's link, so no request value can choose a uid.
- A pending link first had no link. The panel then decided on "Wrong player? Pick again", a small text link (not a button), so the waiting line stays the message and the card's one primary button stays absent in that state.
- The no-link state links to the picker, because the picker is the D142 flow the issue names ("the existing D142 flow").
- No tint on the card (designer's nice-to-have): DESIGN.md keeps tints and ornaments off cards, except the thank-you note.

## Deviations
- None from the issue. The task prompt added RU, which is done.

## Verified
- `pnpm vitest related --run` on the changed files: exit 0, 158 files, 1101 tests.
- Deliberate breaks, each restored and checked by hash:
  - a pending link treated as open: the pending test failed;
  - the name read from another uid: the approved and pending tests failed;
  - `?uid=501` added to the link: the approved and no-link tests failed;
  - `?uid=502` on the pending card's "Pick again" link: the pending test failed.
- e2e `board.spec.ts`, `self-report.spec.ts` and `isolation.spec.ts` (phone and wide), on 63a581f3 before the "Pick again" link: exit 0, 44 passed, 1 skipped (self-report runs on phone only by design). Not rerun after it.
- 360 px shots of the real board (production build, seeded e2e data) in `wt/_shots/988/before`, `after-round1` and `after`. They cover EN light and dark, PT-BR, FR and RU, a linked member, a pending one, one with no link, and an officer's preview. The week strip's top is at 392–452 px for a member and 536 px in the officer's preview, on a 780 px screen. Both buttons and the "Pick again" link are 44 px tall. The refreshed pending shots replace the round-2 ones, which are kept in `after-round2-pending/`; their measures are in `after/measures-pending-round3.json`. No sideways scroll.
- Panel: designer APPROVE (round 2), member on a phone APPROVE, adversarial privacy APPROVE.
- `pnpm check` on the final code: exit 0.

## Open issues
- None blocking.

## Next
- The lead "Your officers keep this page. New here? Start here ↓" wraps with "Start here" alone on the next line in FR and RU (pre-existing, designer).
- The member reviewer found "Where you're needed" vague and suggested "Pick your name in the game" for "Pick your player". This is a copy question across the Me page.

Docs corrected: docs/decisions/D142 (dated amendment: the board's way to the own page, and the board's database cost line).

What was missing from the task prompt? Whether a pending member should get a way back to the picker from the board. I first read the issue as no link; the panel then decided on "Wrong player? Pick again".

PR: (added by the orchestrator)
