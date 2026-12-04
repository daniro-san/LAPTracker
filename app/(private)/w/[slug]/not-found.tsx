// A wrong link under /w/[slug] (issue 908): inside the desk frame, with a way back to Home, for a signed-in
// officer. Anyone else (signed out, a member, no such workspace) gets the public 404, which says nothing about
// the workspace. A not-found file has no params, so the workspace comes from the path the proxy passes on.
// Next renders this file with every page under /w/[slug], not only when it is shown (issue 1204), so it reads
// nothing of its own: the access check is the page's own, shared per request (`deskAccess`), and the frame
// leaves out the tabs' waiting counts and the read status bar.
import { headers } from "next/headers";

import { chip } from "@/lib/brand/components/controls";
import { NO_WAITING } from "@/lib/private/import-view";
import { SLUG } from "@/lib/private/sign-in";

import PublicNotFound from "../../../not-found";
import { deskAccess } from "../../_ui/desk-door";
import { SignedInFrame, workspaceWords } from "../../_ui/Frame";

/**
 * The members' board's own pages. They send an officer or a read-only seat away before any `notFound()`, so
 * there this page is only ever a member's, the public 404: no desk access check on top of the board's own.
 */
const BOARD_PAGE = /^\/w\/[^/]+\/board(?:\/me)?$/;

export default async function DeskNotFound() {
  const path = (await headers()).get("x-pathname") ?? "";
  const slug = path.match(/^\/w\/([^/]+)/)?.[1];
  if (!slug || !SLUG.test(slug) || BOARD_PAGE.test(path)) return <PublicNotFound />;
  const access = await deskAccess(slug);
  if (!access.ok) return <PublicNotFound />;
  const { language, t } = await workspaceWords(slug);
  return (
    <SignedInFrame
      access={access}
      language={language}
      t={t}
      current={null}
      waiting={NO_WAITING}
      readStatus={false}
    >
      <h1 className="font-display text-display-lg">{t["desk.notFound.title"]}</h1>
      <p className="mt-2 max-w-(--measure)">{t["desk.notFound.body"]}</p>
      <a href={`/w/${slug}`} className={`${chip(true)} mt-4`}>
        {t["desk.notFound.home"]}
      </a>
    </SignedInFrame>
  );
}
