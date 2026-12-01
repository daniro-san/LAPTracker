## D179 — Members ask for a caravan role; officers see who asked, oldest first (2026-12-01, owner via issue #1130; build agent; amends D178)

Why: an officer lets members ask her to be Coachman or VIP on an Alliance Caravan (officer feedback relayed by the owner on issue 1130, 2026-12-01). Until now there was no way for a member to ask: officers picked the seats and the standby (D178) on their own.

**Scope: one standing ask per member.** A member has at most one open ask per workspace. It stays until the member withdraws it or an officer seats them, in any caravan. It is not tied to a caravan week, so a member asks once and officers read one list. Standby does not clear an ask: standby is not a caravan role (D178).

**Storage.** `caravan_asks(workspace_id, uid, role, asked_at)`, primary key (workspace, uid), migration `0107_caravan_asks`. `role` is `coach`, `vip` or `either`. Asking again while an ask is open keeps the first one (its role and day); to change the role the member withdraws and asks again. Deleted with the workspace and downloaded as `caravan-asks.csv` (D125).

**The member's side.** On their own page (`/w/[slug]/board/me`, D142), behind `requireBoard`, an approved link and the board and Caravans switches (D126), the "Caravan roles" card offers Coachman, VIP, or Coachman or VIP. `POST /api/w/[slug]/me/caravan` takes `{action: "ask", role}` or `{action: "withdraw"}`, strict: the uid is the link's, never the request's. A member no longer on the roster cannot ask (409 `left`). Once asked, the card says "You asked on {day}: {role}." and that the ask ends with a seat or a withdraw. It shows no position in the list and no promise.

**The officers' side.** The desk's Caravans page lists "Asked for a role": the members of the alliance's newest roster with an open ask, oldest ask first, with the role and the day. An ask from a member who left is not shown (the row stays until it is withdrawn, seated or the workspace is deleted). Officers seat from a seat's picker, as before, with the same field versions and 409. Each picker adds, below the suggestions, the members who asked for that pick and qualify under the suggestions' rules: not away on the caravan's day, no caravan role in the 7 days before it, not already in a seat (and, for standby, not already on standby). Those already in the suggestions are not repeated there. An ask for VIP is an ask for the caravan's second seat, VIP or Guardian, whichever the officers run that week; standby takes any ask.

**Seating clears the ask.** The calendar's edit that puts a member in the Coachman or the VIP or Guardian seat deletes their ask in the same transaction (`lib/private/calendar.ts`, INVARIANT caravan.seat-clears-ask).

**The suggestions (amends D178).** A suggested member who asked for that pick gets the reason "Asked for this role" (for standby, "Asked for a caravan role"), placed before the other good-news reasons; at most two reasons still show. Asking changes no rank and no one's place in the suggestions: the suggestions are the same with or without asks. A member who never asks is never treated worse.

**People first (D75).** Asking never guarantees a seat, and nothing is automatic: an ask seats no one and is never a reason to skip anyone. Officers still decide.

**Privacy (D71, D163).** Asks are own-alliance only: every read takes the workspace's access and the newest roster of its own alliance. A name never goes to logs, run_logs, Discord, AI or analytics. The browser event `ws_caravan_ask_sent` carries `change` (`ask`, `withdraw`) and, on an ask, `role`; never who.
