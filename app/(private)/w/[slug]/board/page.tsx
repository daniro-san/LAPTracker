// /w/[slug]/board, the members' board (D105, issue 331): read-only, for a member's session and for an officer
// looking at what members see. The access check first (requireBoard: never a WorkspaceAccess), then this
// week's member-marked Calendar entries on the viewer's own clock with server time beside them, the notices
// marked for members with their end day, and Start here. With the `war-room` flag, one line per war room the
// alliance is in, naming the other alliances by tag (D187). Nothing about any person but the viewer's own linked
// player's name, on the way to their own page (issue 988).
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";

import { getEnv } from "@/lib/env";
import { withPageDb } from "@/lib/page";
import { pageReader, requireBoard, type CookieReader } from "@/lib/private/access";
import { boardView } from "@/lib/private/board";
import type { WorkspaceDictionary } from "@/lib/private/dictionary";
import { channelNames } from "@/lib/private/discord-webhooks";
import { featureOn } from "@/lib/private/features";
import { SLUG } from "@/lib/private/sign-in";
import { alliancesText, boardWarRooms } from "@/lib/private/war-room";
import { serverDay } from "@/lib/schedule";
import { fill } from "@/lib/words";

import { boardFrame, BoardPerson } from "../../../_ui/BoardAccount";
import { BoardOwnPage } from "../../../_ui/BoardOwnPage";
import { ReachLine } from "../../../_ui/BoardReach";
import { LINK, Notices, StartHere, Week } from "../../../_ui/BoardSections";
import { BoardSectionsSeen } from "../../../_ui/BoardSectionsSeen";
import { BoardThanks } from "../../../_ui/BoardThanks";
import { Feedback } from "../../../_ui/Feedback";
import { DeletionNotice, Frame, workspaceWords } from "../../../_ui/Frame";
import { refuse } from "../../../_ui/refuse";

export const metadata: Metadata = { title: "Members’ board" };

/** A strip that stays on screen while scrolling, so a preview is never taken for the member view. */
/**
 * A strip that stays on screen while scrolling, so a preview is never taken for the member view. Edge to
 * edge while the page fills the window; from 1024, where the page is narrower than the window, its edges
 * are the content column's (issue 412 UX pass).
 */
function PreviewStrip({ slug, t }: { slug: string; t: WorkspaceDictionary }) {
  return (
    <aside className="sticky top-0 z-20 -mx-4 -mt-5 mb-4 flex flex-wrap items-center justify-between gap-x-3 bg-plum px-4 py-1 text-paper sm:-mx-6 sm:px-6 lg:mx-0 lg:px-3">
      <p className="py-2 font-semibold">{t["board.preview"]}</p>
      <a
        href={`/w/${slug}`}
        className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
      >
        {t["board.preview.back"]}
      </a>
    </aside>
  );
}

/**
 * INVARIANT workspace.access-first: nothing private is read before the access check. D126: the board's
 * read only while the board is on, and with notices off it shows none (they stay stored).
 */
function readBoard(slug: string, jar: CookieReader, now: Date, today: string) {
  return withPageDb(async (db) => {
    const access = await requireBoard(db, slug, jar, now);
    if (!access.ok || !featureOn(access, "board"))
      return { access, view: null, channel: null, warRooms: [] };
    // D129: the members' channel's name only, the workspace's own or else the site's. D187: the war rooms
    // the alliance is in, behind the `war-room` flag.
    const [view, channels, warRooms] = await Promise.all([
      boardView(db, access, today),
      channelNames(db, access, getEnv()),
      boardWarRooms(db, access, now),
    ]);
    // D126: with notices off the view has none (boardView); they stay stored.
    return { access, view, channel: channels.members, warRooms };
  });
}

export default async function BoardPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!SLUG.test(slug)) notFound();
  const jar = pageReader(await cookies());
  const now = new Date();
  const env = getEnv();
  const today = serverDay(now, env);
  const { access, view, channel, warRooms } = await readBoard(slug, jar, now, today);
  if (!access.ok) {
    refuse(slug, access.reason, `/w/${slug}/board`);
    redirect(`/w/${slug}`);
  }
  // D126: the board turned off for the alliance is not there. An officer goes to Home; a member has
  // nothing else here, so the standard not-found page.
  if (!featureOn(access, "board")) {
    if (access.officer) redirect(`/w/${slug}`);
    notFound();
  }
  const { language, t } = await workspaceWords(slug);
  const { alliance } = access;
  if (!view) redirect(`/w/${slug}`);
  const linked = new Set(view.entries.flatMap((e) => (e.noticeId === null ? [] : [e.noticeId])));
  return (
    <Frame {...boardFrame(access, language, t)}>
      <BoardPerson env={env} access={access} language={language} />
      <BoardSectionsSeen />
      {access.officer && <PreviewStrip slug={slug} t={t} />}
      <DeletionNotice
        slug={slug}
        purgeAfter={access.purgeAfter}
        officer={access.officer}
        t={t}
        language={language}
      />
      <h1 className="font-display text-display-lg">{t["board.title"]}</h1>
      {/* Issue 772: the thank-you first, so a member named on it sees that before anything else. */}
      <BoardThanks
        thanks={view.thanks}
        thanked={view.thanked}
        t={t}
        language={language}
        slug={slug}
        alliance={alliance}
        officer={access.officer}
      />
      <p className="mt-1">
        {t["board.lead"]}{" "}
        <a href="#board-start" className={LINK}>
          {t["board.lead.start"]}
        </a>
      </p>
      {access.officer && <p className="text-body-sm text-ink/75">{t["board.preview.only"]}</p>}
      {/* D187 decision 4: each war room the alliance is in, by the other alliances' tags only. */}
      {/* Outside session replay, as the room itself (D163 amendment from D187). */}
      {warRooms.length > 0 && (
        <div className="ph-no-capture">
          {warRooms.map((others) => (
            <p
              key={others.map((a) => a.unionId).join()}
              className="mt-3 border-l-4 border-plum pl-3"
            >
              {fill(t["warRoom.board"], { tags: alliancesText(others, language) })}
            </p>
          ))}
        </div>
      )}
      <BoardOwnPage slug={slug} own={view.own} t={t} />
      <Week {...{ t, language, today, now: now.getTime() }} {...view} />
      <Notices t={t} language={language} notices={view.notices} linked={linked} />
      <StartHere
        t={t}
        language={language}
        texts={view.startHere}
        channel={channel}
        guildId={access.guildId}
        edit={access.officer ? `/w/${slug}/start-here` : null}
      />
      {env.POSTHOG_QUERY_API_KEY && <ReachLine t={t} />}
      <Feedback slug={slug} area="board" language={language} t={t} />
    </Frame>
  );
}
