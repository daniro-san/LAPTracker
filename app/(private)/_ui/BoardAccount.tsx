// The members' board's header (D105, issue 907), on the board and on a member's own page (D142): the desk's
// one row with the board's name, and the account sheet with none of the officer's rows, whoever looks. An
// officer's preview names no officer and has no Sign out; its header says so after the tag. `BoardPerson`
// names the visitor to PostHog on both pages, so the Me page's events carry the alliance too (issue 1064).
import { analyticsPerson } from "@/lib/analytics/person";
import { isolate } from "@/lib/copy";
import type { Env } from "@/lib/env";
import type { BoardAccess } from "@/lib/private/access";
import type { WorkspaceDictionary, WorkspaceLanguage } from "@/lib/private/dictionary";
import { fill } from "@/lib/words";

import { accountWords } from "./account-words";
import { AccountSheet } from "./AccountSheet";
import { AnalyticsPerson } from "./AnalyticsPerson";

export function boardFrame(
  access: Pick<BoardAccess, "slug" | "officer" | "name" | "alliance">,
  language: WorkspaceLanguage,
  t: WorkspaceDictionary,
) {
  const { slug, officer, alliance } = access;
  const name = officer ? null : (access.name ?? "");
  const preview = officer ? t["board.previewing"] : "";
  const subtitle = [alliance?.tag ?? alliance?.name, preview].filter(Boolean).join(" · ");
  return {
    language,
    t,
    slug,
    title: t["board.name"],
    ...(subtitle && { subtitle }),
    account: (
      <AccountSheet
        slug={slug}
        t={accountWords(t)}
        language={language}
        name={name}
        who={name === null ? preview : fill(t["shell.signedIn"], { name: isolate(name) })}
        alliance={[alliance?.tag, alliance?.name].filter(Boolean).join(" · ")}
      />
    ),
  };
}

/** The board's visitor to PostHog by a pseudonymous id (D115), when analytics is on. */
export function BoardPerson(props: {
  env: Env;
  access: Pick<BoardAccess, "officer" | "userId" | "slug" | "alliance">;
  language: WorkspaceLanguage;
}) {
  const { access } = props;
  const person = analyticsPerson(props.env, {
    userId: access.userId,
    tier: access.officer ? "officer" : "member",
    slug: access.slug,
    alliance: access.alliance,
    language: props.language,
  });
  return person && <AnalyticsPerson {...person} />;
}
