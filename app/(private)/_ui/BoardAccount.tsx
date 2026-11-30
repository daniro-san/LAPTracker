// The members' board's header (D105, issue 907), on the board and on a member's own page (D142): the desk's
// one row with the board's name, and the account sheet with none of the officer's rows, whoever looks. An
// officer's preview names no officer and has no Sign out; its header says so after the tag.
import { isolate } from "@/lib/copy";
import type { BoardAccess } from "@/lib/private/access";
import type { WorkspaceDictionary, WorkspaceLanguage } from "@/lib/private/dictionary";
import { fill } from "@/lib/words";

import { accountWords } from "./account-words";
import { AccountSheet } from "./AccountSheet";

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
