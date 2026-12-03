// /w/[slug]/link?k=<secret>, the alliance link (D177, issue 1054): the members' board's allow-list for members
// without Discord, read-only and with no sign-in. The door first (requireLink: the secret in constant time, a
// wrong one counted under the IP), then only `linkView`: this week's member-marked events and the notices
// marked for members, drawn by the board's own sections. Never the map, a position, a personal figure, a
// member's own page, the thanks card or Start here. A wrong, replaced or turned-off link, or one at the IP's
// limit, is the standard not-found page. The secret is in the query string, which analytics drops
// (lib/analytics/sanitise.ts); the page sends no Referer and is noindex (here and next.config.ts), and
// proxy.ts keeps every /w page out of any shared cache. An open counts as the server's
// `alliance_link_opened` (issue 1064): the workspace and its alliance's tag only, never the secret or the IP.
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";

import { captureServer, eventWorkspace, sendLater } from "@/lib/analytics/server";
import { clientIp } from "@/lib/client-ip";
import { getEnv } from "@/lib/env";
import { withPageDb } from "@/lib/page";
import { requireLink } from "@/lib/private/alliance-link";
import { linkView } from "@/lib/private/board";
import { featureOn } from "@/lib/private/features";
import { SLUG } from "@/lib/private/sign-in";
import { serverDay } from "@/lib/schedule";

import { Notices, Week } from "../../../_ui/BoardSections";
import { Frame, workspaceWords } from "../../../_ui/Frame";

export const metadata: Metadata = {
  title: "Alliance board",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

export default async function LinkPage(props: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ k?: string | string[] }>;
}) {
  const [{ slug }, { k }] = await Promise.all([props.params, props.searchParams]);
  if (!SLUG.test(slug) || typeof k !== "string") notFound();
  const now = new Date();
  const today = serverDay(now, getEnv());
  const ip = clientIp(await headers());
  // INVARIANT workspace.access-first: nothing of the workspace is read before the door.
  const page = await withPageDb(async (db) => {
    const access = await requireLink(db, slug, k, ip, now);
    if (!access.ok || !featureOn(access, "board")) return null;
    return { alliance: access.alliance, view: await linkView(db, access, today) };
  });
  if (!page) notFound();
  const { view, alliance } = page;
  const where = eventWorkspace({ slug, alliance });
  sendLater(() =>
    captureServer(getEnv(), fetch, [{ event: "alliance_link_opened", properties: {}, where }]),
  );
  const subtitle = alliance?.tag ?? alliance?.name;
  const { language, t } = await workspaceWords(slug);
  const linked = new Set(view.entries.flatMap((e) => (e.noticeId === null ? [] : [e.noticeId])));
  return (
    <Frame language={language} t={t} title={t["board.name"]} {...(subtitle && { subtitle })}>
      <h1 className="font-display text-display-lg">{t["board.title"]}</h1>
      <p className="mt-1">{t["alink.page.lead"]}</p>
      <Week {...{ t, language, today, now: now.getTime() }} {...view} />
      <Notices t={t} language={language} notices={view.notices} linked={linked} />
    </Frame>
  );
}
