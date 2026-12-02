# feat/916-shorter-discord-card

Part of #916 ("Alliance settings: a shorter Discord card").

## Built
- `app/(private)/_ui/DiscordChannels.tsx`: each Discord channel (leaders', members', Raid Shield) is one closed row in the desk's shared fold (`Fold.tsx`), named by its channel (`labelledBy`). The row shows the channel name (with the "Leaders only" tag for the Raid Shield channel), its state in a few words under it, and on the right "Set up" (nothing usable yet) or "Manage" (set or the site's channel). States: "Set · #name" and "Site’s channel · #name" in sage, "Not set" in muted ink, "Paste it again" in seal.
- Inside the row, in this order: the Raid Shield privacy line, the longer line for the site's channel or the re-paste case, the existing buttons (Send a test message, Replace or Add a webhook, Remove) or the form, then the result line. No flow changed: save, test, replace, remove, re-paste, the site's channel and "saving is off" keep their code paths.
- The line "Posts show each webhook’s name and picture…" is said once, under the rows, instead of on every card.
- The how-to's last sentence now says to tap Set up on the channel and paste it there (it said "Paste it here", but the fields are inside the closed rows).
- Copy in EN, PT-BR, FR and RU (`lib/private/dictionary.discord.ts`, `dictionary.discord-fr.ts`, `dictionary.ru.ts`, stamps). New keys: `discord.hooks.look`, `discord.row.none|site|reenter|setUp|manage`. Removed: `discord.channel.look` (replaced), `discord.hook.none` (replaced by `discord.row.none`), `discord.hook.noneShield` (the shield's own help line already says no summary is posted without the channel).
- `app/(private)/_ui/DiscordChannels.test.ts`: three tests, one per behaviour (the help line once and under the rows; each channel a closed row with name, state and action; the form and longer lines inside the row).

## Decisions
- The issue's "Set up ›" is the fold's ▾ after the action word, so the row matches every other desk fold (DESIGN.md "Fold and long lists").
- The rows start closed even for a channel not set yet; the how-to above them stays open while any channel is unset, and now points to Set up.
- "Not set" without a full stop, as the issue words it, so the three row states read alike.

## Deviations
- None from the issue. The page was 9,013 px at 360 px on the e2e seed before this change, not the 13,775 px the issue measured (other changes since had already shortened it).

## Verified
- Heights at 360 px (e2e production build, seed workspace, officer): Channels block 2,100 px (nothing set) / 1,799 px (leaders set) → 586 px; whole Discord card 2,615 → 1,101 px; settings page 9,013 → 7,499 px.
- Deliberate breaks, one per test, each failing only its own test, file restored and hash-checked: the help line put back inside each row; the row always saying "Set up"; the re-paste explanation dropped from inside the row.
- `pnpm vitest related --run` on the changed files: exit 0, 152 files, 1,060 tests passed.
- `pnpm check`: exit 0 (Vitest 3,822 passed, 27 skipped; i18n up to date in every language).
- e2e `desk-account.spec.ts` and `isolation.spec.ts`, phone and wide, on a fresh production build with my own Postgres 18: exit 0, 57 passed. The isolation sweep includes `/w/lnk/settings`.
- Review panel (designer, officer on a phone, adversarial) on 360 px before/after shots, light and dark, EN/FR/RU/PT-BR, including the re-paste and site's-channel states.

## Open issues
- FR "Direction seulement" (the Leaders only tag, older copy) reads oddly; "Chefs uniquement" was suggested. Not changed here.
- In dark mode the sage "Set · #name" is close to the muted "Not set" grey (panel nice-to-have); a contrast check of sage against ink/80 on dark paper is worth a follow-up.
- `join.role.unset` still reads "Not set yet." in the member-role step; the channel rows now say "Not set".

## Next
- Follow-up: FR wording of `discord.channel.leadersOnly`.
- Follow-up: dark-mode contrast of sage status text against muted text.
- Optional: name these channel rows as a use of the fold in DESIGN.md "Fold and long lists".

What was missing from the task prompt? The issue's 13,775 px figure is stale; the current baseline had to be measured.

PR: (added by the orchestrator)
