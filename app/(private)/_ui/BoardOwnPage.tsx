// The members' board's way to the viewer's own page (issue 988, D142), near the top above the week: with an
// approved link, a card with their player's name, what the page holds and "Open your page"; while an officer
// has to confirm the link, the one line that says so and a small "Wrong player? Pick again"; with no link, how
// to get one and "Pick your player". Both open the same page, whose picker changes or makes the link. Every
// link is the one address of the viewer's own page, which
// reads the session's link and never a uid from the request. An officer's preview shows their own card.
import { buttonClass } from "@/lib/brand/components/Button";
import { isolate } from "@/lib/copy";
import type { OwnPage } from "@/lib/private/board";
import type { WorkspaceDictionary } from "@/lib/private/dictionary";
import { fill } from "@/lib/words";

import { LINK } from "./BoardText";

export function BoardOwnPage({
  slug,
  own,
  t,
}: {
  slug: string;
  own: OwnPage;
  t: WorkspaceDictionary;
}) {
  const href = `/w/${slug}/board/me`;
  const open = own.state === "open";
  // The same top in every state (panel): "Your page" as the label, then the name or the picker's question.
  return (
    <section aria-labelledby="board-own" className="drawn-card mt-4 px-4 py-3">
      <h2 id="board-own" className="text-label text-ink/75">
        {t["me.title"]}
      </h2>
      {open && own.name !== null && (
        <p className="font-subhead text-display-sm">
          <bdi translate="no">{own.name}</bdi>
        </p>
      )}
      {own.state === "pick" && <p className="font-subhead text-display-sm">{t["me.link.head"]}</p>}
      {own.state === "pending" ? (
        <>
          <p role="status" className="mt-1">
            {fill(t["me.pending"], { name: own.name === null ? "—" : isolate(own.name) })}
          </p>
          {/* Panel, 2026-12-02: a wrong pick is changed on the same page ("Pick another player"). */}
          <a href={href} className={LINK}>
            {t["me.pending.again"]}
          </a>
        </>
      ) : (
        <>
          <p className="mt-1">{open ? t["me.open"] : t["me.pick"]}</p>
          <a href={href} className={buttonClass("primary", "mt-3 w-full sm:w-auto")}>
            {open ? t["me.go"] : t["me.pick.go"]}
          </a>
        </>
      )}
    </section>
  );
}
