# fixtures/

Raw upstream responses, saved as returned (no key, no headers). They are the contract with the
upstream API and the bodies for parser tests. Adding one spends quota or touches the site, so it is a
deliberate act, never a side effect of a test. Bodies include roster fields that are never served
(plan §12.1); tests may read them, nothing else may.

Since 2026-11-16 (D76, issue #308) the values of `x`, `y`, `online`, `last_online_at` and `joined_at` are neutral in every
JSON fixture: numbers `0`, booleans `false`, strings empty, `null` stays `null`, at every depth. The keys stay, so parsers and
blocked-key tests keep their shape. The repository is public and those keys hold players' map coordinates and presence. Fixtures
recorded before that date were scrubbed in place (history was not rewritten); new ones go through
`scripts/neutralise-fixture.ts` in the record-fixture skill.

Since 2026-11-30 (D76 amendment, issue #779) every player name is invented: `nick_name`, `nick`, `leader_name` and the
player rows' `name` on the ranks board. The same script swaps each letter and digit for one of the same case and script,
chosen from the player id, so one player has one name in every file and the length and decoration stay as recorded.
Alliance names, tags and free text are as returned. Bodies recorded before that date were rewritten in place.

Recorded on 2026-11-04 (Wednesday) unless the row gives another date. Quota is per account per UTC day (1,000; `quota.used` in each body).

| Folder | What | Recorded (UTC) | Cost |
|---|---|---|---|
| `probe-67111155-20261104T153003Z/` | Internal API, OGs. `01-before` / `04-after` = `GET /api/alliances/67111155` (`live: true` shape); `02-refresh` = `GET …/refresh` → `405 Method Not Allowed`; `03-status-*` = `GET …/refresh/status` every 10 s for 60 s | 15:30–15:31 | 0 quota (internal, no key) |
| `probe-67110250-20261104T153123Z/` | Internal API with an id the site does not know: `GET /api/alliances/67110250` → `alliance not found`; refresh `GET` → 405; status open | 15:31 | 0 quota |
| `probe-67111155-20261104T153457Z/` | OGs again. `02-refresh` = `POST …/refresh` → `403 Refresh only from the site`; status shows the per-alliance cooldown counting down (557 s → 493 s) | 15:34–15:36 | 0 quota |
| `probe-67110320-20261104T153605Z/` | URSA: `live: false` stub (no `power`, no `updated_at`); `POST …/refresh` → 403; status cooldown 0 in the same minute OGs had 546 s | 15:36–15:37 | 0 quota |
| `v1-20261104T154755Z/` | Documented API round 1 (`scripts/probe-v1.sh`): `GET /v1/quota`, `GET /v1/alliances/67111155`, `GET /v1/alliances/67110320`, `GET /v1/quota` | 15:47 | 4 calls (`used` 1 → 4) |
| `v1-20261104T155902Z/` | Same round 11 min later: both alliances `cached: false`, `updated_at` = read time again (refresh-on-read, plan §3.7) | 15:59 | 4 calls (`used` 5 → 8) |
| `v1-ids/<union_id>.json` | `GET /v1/alliances/{id}` for the 18 §7 alliances not covered above (Session 0). All `200`, `cached: false`, `name`/`abbr` equal to the board | 19:40:10–19:40:56 | 19 calls (`used` 32 → 50; one `502` on 67110584 counted and was retried once) |
| `v1-ids/67111040.json` | `GET /v1/alliances/67111040` (AFR, AllianceFr): candidate to replace TRM; `rank.rank` 19, `cached: false`, 73 members, one member with `kills: null`. Recorded in Session 1 at the owner's request. FGH (67111128) returned `502` twice and was not saved | 19:52–19:53 | 7 calls (`used` 51 → 57: quota ×3, AFR 502 + 200, FGH 502 ×2) |
| `v1-ids/67111128.json` | `GET /v1/alliances/67111128` (FGH, MegaDeath), the Session 2 live smoke test (`lib/sources/v1.live.test.ts`) through the real client: `200`, `rank.rank` 20, `cached: false`, 67 members, two with `kills: null`. Saved as `JSON.stringify` of the parsed body (byte-identical to the original for all 23 earlier `/v1` bodies, measured) | 20:23 | 1 call (`used` 57 → 58) |
| `ranks-325-20261104T201831Z/ranks.json` | Internal ranks board, `GET /api/servers/catalog/325/ranks` (User-Agent only, no key, no Origin/Referer/cookies): `boards[]` incl. `alliance_power` (98 rows) and `alliance_kills` (97 rows), `score` as a digit string, `pulled_at` 16:41:48 UTC; top-level `cached: true, stale: false` | 20:18 | 0 quota (internal) |
| `v1-20261116T105019Z/` | Documented API on 2026-11-16 (Monday), after that day's daily roster read failed with `v1.schema` for 7 alliances: `GET /v1/quota`, `GET /v1/alliances/{id}?fresh=1` for OGs (67111155), FGH (67111128) and AFR (67111040), `GET /v1/quota`. All `200`, `cached: false`, `X-Cache: live`, `cache_seconds` 3600; new top-level keys `age_seconds` and `refreshing`. 1, 3 and 6 members have `rank_code: null`, `rank_label: ""` and the extra keys `player_id`, `level`, `sid`. `power` equals the power sum of the other members, and `member_count` counts all of them (OGs: 101 with `capacity` 100) | 2026-11-16 10:50 | 5 calls (`used` 22 → 26) |

`screenshots/` is not upstream data: OCR text with invented names, an invented roster and three synthetic pictures, for `lib/screenshot` (D74, issue #617). It has its own README. No quota, no site call.

The internal refresh endpoint is closed to us on purpose (plan §3.5). No fixture will ever be recorded from it again.
