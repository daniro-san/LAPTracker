// A wrong link under /w/[slug] (issue 908): inside the desk frame, with a way back to Home, for a signed-in
// officer. Anyone else (signed out, a member, no such workspace) gets the public 404, which says nothing about
// the workspace. A not-found file has no params, so the workspace comes from the path the proxy passes on.
import { cookies, headers } from "next/headers";

import { chip } from "@/lib/brand/components/controls";
import { withPageDb } from "@/lib/page";
import { pageReader, requireWorkspace } from "@/lib/private/access";
import { toReviewCount } from "@/lib/private/import-view";
import { RENEW_MS } from "@/lib/private/session";
import { SLUG } from "@/lib/private/sign-in";

import PublicNotFound from "../../../not-found";
import { SignedInFrame, workspaceWords } from "../../_ui/Frame";

export default async function DeskNotFound() {
  const slug = (await headers()).get("x-pathname")?.match(/^\/w\/([^/]+)/)?.[1];
  if (!slug || !SLUG.test(slug)) return <PublicNotFound />;
  const jar = pageReader(await cookies());
  const now = new Date();
  const page = await withPageDb(async (db) => {
    const access = await requireWorkspace(db, slug, jar, now, RENEW_MS);
    return access.ok ? { access, waiting: await toReviewCount(db, access, now) } : null;
  });
  if (!page) return <PublicNotFound />;
  const { language, t } = await workspaceWords(slug);
  return (
    <SignedInFrame
      access={page.access}
      language={language}
      t={t}
      current={null}
      waiting={page.waiting}
    >
      <h1 className="font-display text-display-lg">{t["desk.notFound.title"]}</h1>
      <p className="mt-2 max-w-(--measure)">{t["desk.notFound.body"]}</p>
      <a href={`/w/${slug}`} className={`${chip(true)} mt-4`}>
        {t["desk.notFound.home"]}
      </a>
    </SignedInFrame>
  );
}
