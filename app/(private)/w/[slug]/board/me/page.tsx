// /w/[slug]/board/me (issue 487, D142): a member's own page on the members' board. The board's door first
// (requireBoard), then the link: with none, the member picks their player ("This is me", D87); while an
// officer has to confirm it, a waiting line and nothing private; once approved, only their own data (the
// MeAccess carries the link's uid, never the request's). A member no longer in the newest roster sees why
// the page is closed. An officer sees their own page the same way. Issue 914: the public player page's head
// and its 7, 30 and 90 days chips (`?range=`); then where they're needed, their progress and thanks, and only
// then the forms, "Tell your officers" and "Days you are away" as rows that open a sheet.
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import type { ComponentProps } from "react";

import { rangeOf } from "@/app/_ui/growth";
import { MarginNote } from "@/lib/brand/components/layout/MarginNote";
import { PageHead } from "@/lib/brand/components/layout/PageHead";
import { Spread } from "@/lib/brand/components/layout/Spread";
import { dayIn } from "@/lib/calendar-time";
import { getEnv } from "@/lib/env";
import { killsGainsPaused } from "@/lib/flags";
import type { GrowthRange } from "@/lib/growth-range";
import { withPageDb } from "@/lib/page";
import { meAccess, pageReader, requireBoard, type CookieReader } from "@/lib/private/access";
import { calendarDates, stOf } from "@/lib/private/calendar-words";
import { ownCaravanAsk, type OwnCaravanAsk } from "@/lib/private/caravan-asks";
import type { WorkspaceDictionary, WorkspaceLanguage } from "@/lib/private/dictionary";
import { kvkPlanEn, type KvkPlanWords } from "@/lib/private/dictionary.kvk-plan";
import { selfReportWords } from "@/lib/private/dictionary.self-report";
import { featureOn } from "@/lib/private/features";
import { meKvkView, type MeKvkView } from "@/lib/private/kvk-claims";
import { meView, ownPhoto, type MeView } from "@/lib/private/me";
import { linkedName, linkPicker, type LinkPicker } from "@/lib/private/me-link";
import { cardFormats } from "@/lib/private/member-card";
import {
  ownAwayDays,
  ownReport,
  REPORT_FIELDS,
  reportSummary,
  type OwnAway,
  type OwnReports,
} from "@/lib/private/self-report";
import { SLUG } from "@/lib/private/sign-in";
import type { Photo } from "@/lib/queries";
import { fill } from "@/lib/words";

import { boardFrame, BoardPerson } from "../../../../_ui/BoardAccount";
import { LINK } from "../../../../_ui/BoardSections";
import { calendarWords } from "../../../../_ui/calendar-data";
import { editorWords } from "../../../../_ui/facts-form";
import { Feedback } from "../../../../_ui/Feedback";
import { Frame, workspaceWords } from "../../../../_ui/Frame";
import { meLinkWords } from "../../../../_ui/me-link-words";
import { MeAway } from "../../../../_ui/MeAway";
import { MeCaravan } from "../../../../_ui/MeCaravan";
import { MeKvk } from "../../../../_ui/MeKvk";
import { MeLink } from "../../../../_ui/MeLink";
import { MeHead, MeNeeded, MeProgress, MeSquads, MeWeek } from "../../../../_ui/MeSections";
import { MeSelfReport } from "../../../../_ui/MeSelfReport";
import { MeSheetRow } from "../../../../_ui/MeSheetRow";
import { refuse } from "../../../../_ui/refuse";
import { sheetWords } from "../../../../_ui/sheet-words";

export const metadata: Metadata = { title: "Your page" };

type Shown =
  | { kind: "pick"; picker: LinkPicker }
  | { kind: "pending"; name: string | null }
  | {
      kind: "me";
      view: MeView;
      photo: Photo;
      reports: OwnReports;
      away: OwnAway | null;
      /** Issue 831: the next KvK's roles, while Notices (the plan's switch, D126) is on. */
      kvk: MeKvkView | null;
      /** Issue 1130: while Caravans is on (D126), the member's own caravan ask, or none yet. */
      caravan: { ask: OwnCaravanAsk | null } | null;
    };

/** INVARIANT workspace.access-first: nothing private is read before the access check. */
function readMe(
  slug: string,
  jar: CookieReader,
  at: {
    now: Date;
    zone: string;
    endRead: string;
    language: WorkspaceLanguage;
    t: WorkspaceDictionary;
    paused: boolean;
    range: GrowthRange;
  },
) {
  return withPageDb(async (db) => {
    const board = await requireBoard(db, slug, jar, at.now);
    if (!board.ok || !featureOn(board, "board")) return { board, shown: null };
    const me = meAccess(board);
    const shown: Shown = me
      ? {
          kind: "me",
          ...(await Promise.all([
            meView(db, me, at),
            ownReport(db, board, me),
            ownAwayDays(db, board, me, dayIn(at.zone, at.now.getTime())),
            featureOn(board, "notices") ? meKvkView(db, me, at.now, at.zone) : null,
            featureOn(board, "caravans") ? ownCaravanAsk(db, me, at.zone) : undefined,
            ownPhoto(db, me),
          ]).then(([view, reports, away, kvk, ask, photo]) => ({
            view,
            photo,
            reports,
            away,
            kvk,
            caravan: ask === undefined ? null : { ask },
          }))),
        }
      : board.player
        ? { kind: "pending", name: await linkedName(db, board) }
        : { kind: "pick", picker: await linkPicker(db, board) };
    return { board, shown };
  });
}

/** The KvK plan's words only, for the client card. */
const kvkWords = (t: WorkspaceDictionary) =>
  Object.fromEntries(
    Object.keys(kvkPlanEn).map((k) => [k, t[k as keyof KvkPlanWords]]),
  ) as KvkPlanWords;

/** The saved days as dates in the member's language, for the saved line. */
const awayShown = (away: OwnAway | null, date: (day: string) => string) =>
  away && { from: date(away.from), until: date(away.until) };

/** "Tue, Nov 18" for each field's send, in the member's language and server time. */
const sentDays = (reports: OwnReports, date: (at: Date) => string) =>
  Object.fromEntries(
    REPORT_FIELDS.map((field) => {
      const at = reports[field]?.at;
      return [field, at ? date(new Date(at)) : null];
    }),
  ) as Record<(typeof REPORT_FIELDS)[number], string | null>;

type Link = { slug: string; t: WorkspaceDictionary; language: WorkspaceLanguage };

/** The member's link controls with only their own words, never the whole dictionary (issue 953). */
function OwnLink({
  slug,
  t,
  language,
  state,
}: Link & Pick<ComponentProps<typeof MeLink>, "state">) {
  return <MeLink slug={slug} t={meLinkWords(t)} language={language} state={state} />;
}

/** "This is me": the member picks their player (D87). */
function PickLink({ picker, ...link }: Link & { picker: LinkPicker }) {
  const { t } = link;
  return (
    <section aria-labelledby="me-link" className="drawn-card mt-4 max-w-(--form-max) px-4 py-4">
      <h2 id="me-link" className="font-subhead text-display-sm">
        {t["me.link.head"]}
      </h2>
      <p className="mt-1 text-body-sm">{t["me.link.lead"]}</p>
      {picker.roster.length === 0 ? (
        <p className="mt-2">{t["me.link.noRoster"]}</p>
      ) : (
        <OwnLink {...link} state={{ kind: "pick", picker }} />
      )}
    </section>
  );
}

/** Issue 831: the next KvK's roles, its time in ST and in the member's own. */
function KvkCard({ kvk, slug, t, language }: Link & { kvk: MeKvkView | null }) {
  if (!kvk) return null;
  return (
    <MeKvk
      slug={slug}
      view={kvk}
      day={calendarDates(language).long(kvk.day)}
      st={stOf("kvk", kvk.minute, t)}
      words={kvkWords(t)}
      calendar={calendarWords(t)}
    />
  );
}

/** Issue 914: "Tell your officers" and "Days you are away" as two rows, each with its one-line summary,
 * that open the form in a sheet. */
function MeForms({
  slug,
  t,
  language,
  reports,
  away,
  f,
  zone,
}: Link & {
  reports: OwnReports;
  away: OwnAway | null;
  f: ReturnType<typeof cardFormats>;
  zone: string;
}) {
  const shownAway = awayShown(away, f.date);
  return (
    <div className="drawn-card mt-4">
      <MeSheetRow
        id="me-self"
        head={t["self.head"]}
        summary={reportSummary(reports, t, language, f.date)}
        words={sheetWords(t)}
      >
        <MeSelfReport
          slug={slug}
          language={language}
          serverZone={zone}
          reports={reports}
          words={selfReportWords(t)}
          editor={editorWords(t)}
          days={sentDays(reports, f.date)}
        />
      </MeSheetRow>
      <MeSheetRow
        id="me-away"
        head={t["self.away.head"]}
        summary={shownAway ? fill(t["self.away.state"], shownAway) : t["self.away.none"]}
        words={sheetWords(t)}
      >
        <MeAway
          slug={slug}
          words={selfReportWords(t)}
          away={away}
          shown={shownAway}
          today={dayIn(zone, new Date().getTime())}
        />
      </MeSheetRow>
    </div>
  );
}

function Body(props: {
  shown: Shown;
  slug: string;
  t: WorkspaceDictionary;
  language: WorkspaceLanguage;
  /** When the server rendered the page (epoch ms). */
  now: number;
  range: GrowthRange;
}) {
  const { shown, slug, t, language } = props;
  const link = { slug, t, language };
  if (shown.kind === "pick") return <PickLink {...link} picker={shown.picker} />;
  if (shown.kind === "pending")
    return (
      <section className="drawn-card mt-4 max-w-(--form-max) px-4 py-4">
        <p role="status">{fill(t["me.pending"], { name: shown.name ?? "—" })}</p>
        <OwnLink {...link} state={{ kind: "pending" }} />
      </section>
    );
  const { view, reports, away, kvk, caravan } = shown;
  if (view.left)
    return (
      <section className="drawn-card mt-4 max-w-(--form-max) px-4 py-4">
        <p>{fill(t["me.left"], { name: view.name })}</p>
        <OwnLink {...link} state={{ kind: "linked" }} />
      </section>
    );
  const zone = getEnv().SERVER_TZ;
  const f = cardFormats(language, zone, new Date());
  return (
    <>
      <MeHead view={view} photo={shown.photo} t={t} language={language} />
      <Spread
        marginFirst
        main={
          <>
            {/* Issue 914 (D75): thanks and their own progress first, the forms after. */}
            <MeProgress
              view={view}
              t={t}
              language={language}
              f={f}
              range={props.range}
              hrefOf={(r) => `/w/${slug}/board/me?range=${r}d`}
            />
            <MeWeek view={view} t={t} />
            <KvkCard {...link} kvk={kvk} />
            {caravan && (
              <MeCaravan
                slug={slug}
                words={selfReportWords(t)}
                ask={caravan.ask && { ...caravan.ask, day: f.date(caravan.ask.day) }}
              />
            )}
            <MeForms {...link} reports={reports} away={away} f={f} zone={zone} />
            <MeSquads view={view} />
          </>
        }
        margin={
          <MarginNote id="me-needed" title={t["me.needed.head"]}>
            <p className="py-1 text-body-sm text-ink/75">{t["me.needed.lead"]}</p>
            <MeNeeded view={view} t={t} since={props.now} />
            <div className="py-2">
              <p className="text-body-sm">{fill(t["me.linked"], { name: view.name })}</p>
              <OwnLink {...link} state={{ kind: "linked" }} />
            </div>
          </MarginNote>
        }
      />
    </>
  );
}

export default async function MePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;
  const range = rangeOf((await searchParams).range);
  if (!SLUG.test(slug)) notFound();
  const jar = pageReader(await cookies());
  const now = new Date();
  const { language, t } = await workspaceWords(slug);
  const env = getEnv();
  const paused = await killsGainsPaused();
  const at = { now, zone: env.SERVER_TZ, endRead: env.SNAPSHOT_AFTER, language, t, paused, range };
  const { board, shown } = await readMe(slug, jar, at);
  if (!board.ok) {
    refuse(slug, board.reason, `/w/${slug}/board/me`);
    redirect(`/w/${slug}`);
  }
  // D126: with the board turned off there is no page of a member's own either.
  if (!shown) {
    if (board.officer) redirect(`/w/${slug}`);
    notFound();
  }
  return (
    <Frame {...boardFrame(board, language, t)} wide>
      {/* Issue 1064: this page's events (the self-report's) carry the alliance as the board's do. */}
      <BoardPerson env={env} access={board} language={language} />
      <p>
        <a href={`/w/${slug}/board`} className={LINK}>
          ← {t["me.back"]}
        </a>
      </p>
      <PageHead id="me-title" title={t["me.title"]} meta={t["me.lead"]} />
      {board.officer && <p className="mb-2 text-body-sm text-ink/75">{t["me.preview"]}</p>}
      <Body shown={shown} slug={slug} t={t} language={language} now={now.getTime()} range={range} />
      <Feedback slug={slug} area="board" language={language} t={t} />
    </Frame>
  );
}
