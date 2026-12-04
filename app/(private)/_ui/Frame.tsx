// The workspace frame (D71, brand proposal): the burgundy header, the page, and, once signed in, the five
// destinations: bottom tabs below 768, the side rail from 768 and the labelled sidebar with each
// destination's views from 1280 (AppShell, D122). Designed at 360 px; every control is 44 px or more.
// Signed in, the header is one row (issue 907): the workspace's icon and name with the alliance's tag, the
// "?" that opens the first-use cards (issue 312, desk only) and the account button; with no account, the name
// and EN · PT · FR.
// Pages keep the 960 px width until each is laid out for the wider widths (D122 rollout); a page laid out
// passes `wide`.
import { cookies, headers } from "next/headers";
import { type ReactNode, Suspense } from "react";

import { analyticsPerson } from "@/lib/analytics/person";
import { AppShell } from "@/lib/brand/components/layout/AppShell";
import { isolate } from "@/lib/copy";
import { dateWords } from "@/lib/date-words";
import { getEnv } from "@/lib/env";
import type { WorkspaceAccess } from "@/lib/private/access";
import { WORKSPACE_INTRO_COOKIE, WORKSPACE_LANG_COOKIE } from "@/lib/private/cookies";
import {
  isWorkspaceLanguage,
  pickWorkspaceLanguage,
  WORKSPACE_DICTIONARIES,
  type WorkspaceDictionary,
  type WorkspaceLanguage,
} from "@/lib/private/dictionary";
import type { Waiting } from "@/lib/private/import-view";
import { frameReadStatus } from "@/lib/private/read-status";
import { SLUG } from "@/lib/private/sign-in";
import { fill } from "@/lib/words";
import { iconPath } from "@/lib/workspace-branding";
import type { Feature } from "@/lib/workspace-features";

import { accountWords } from "./account-words";
import { AccountLink, AccountSheet } from "./AccountSheet";
import { AnalyticsPerson } from "./AnalyticsPerson";
import { DeletionBanner } from "./DeletionBanner";
import { deskBranding, deskDefaultLanguage } from "./desk-workspace";
import { type DeskView, SideNav, Tabs, VIEW_TAB } from "./DeskNav";
import { Feedback, FEEDBACK_FOOT } from "./Feedback";
import { FirstUse } from "./FirstUse";
import { LanguageSwitch } from "./LanguageSwitch";
import { ProfileSheet } from "./ProfileSheet";
import { ReadStatusBar } from "./ReadStatusBar";
import { SignedOutProvider } from "./SignedOut";
import type { TabId } from "./TabIcon";

/**
 * The request's workspace language and its words (the switch's cookie, else the workspace's saved language
 * when its `slug` is given, else Accept-Language).
 */
export async function workspaceWords(slug?: string): Promise<{
  language: WorkspaceLanguage;
  t: WorkspaceDictionary;
}> {
  const [jar, head] = await Promise.all([cookies(), headers()]);
  const cookie = jar.get(WORKSPACE_LANG_COOKIE)?.value;
  // A valid cookie wins, so the saved language is read only for a viewer who has not switched.
  const preset =
    !isWorkspaceLanguage(cookie) && slug && SLUG.test(slug)
      ? await deskDefaultLanguage(slug)
      : null;
  const language = pickWorkspaceLanguage(cookie, head.get("accept-language"), preset);
  return { language, t: WORKSPACE_DICTIONARIES[language] };
}

/** The header's row: one line of 44 px controls once signed in (`account`). */
async function HeaderBar({
  language,
  t,
  title,
  subtitle,
  account,
  slug,
  help,
}: {
  language: WorkspaceLanguage;
  t: WorkspaceDictionary;
  title: string;
  subtitle: string | undefined;
  account: ReactNode;
  slug: string | undefined;
  help: ReactNode;
}) {
  // Issue 462 (D167): the alliance's chosen icon beside the name, once signed in.
  const branding = slug ? await deskBranding(slug, t["app.name"]) : null;
  return (
    <div
      className={`flex flex-wrap items-center gap-x-3 gap-y-1 ${account ? "min-h-15 py-1.5" : "py-3"}`}
    >
      {/* Signed in, the words take the room the buttons leave, and the buttons go under them only when the
          longest word does not fit (200% text). With no account (issue 720) they take their own width first:
          EN · PT · FR goes under them instead of each wrapping. */}
      <div
        className={`flex max-w-full items-center gap-x-3 ${account ? "flex-1" : "min-w-0 flex-auto"}`}
      >
        {slug && branding && (
          <img
            src={iconPath(branding, slug, 192)}
            alt=""
            width={32}
            height={32}
            className="size-8 shrink-0 rounded-xs bg-wax-paper object-cover"
          />
        )}
        <div className={`min-w-0 ${account ? "flex flex-wrap items-baseline gap-x-3" : ""}`}>
          <p
            className={`max-w-full font-display text-display-sm ${account ? "leading-tight" : ""}`}
          >
            {title}
          </p>
          {subtitle && <p className="max-w-full text-body-sm opacity-90">{subtitle}</p>}
        </div>
      </div>
      <div className="ml-auto flex shrink-0 items-center gap-x-1">
        {help}
        {account ?? <LanguageSwitch current={language} label={t["lang.aria"]} />}
      </div>
    </div>
  );
}

export async function Frame({
  language,
  t,
  title,
  subtitle,
  account,
  slug,
  tabs,
  wide = false,
  children,
}: {
  language: WorkspaceLanguage;
  t: WorkspaceDictionary;
  /** The name in the header; the Officers' Desk unless given (the members' board, D105). */
  title?: string;
  /** Beside the name, or under it where they do not fit on one line: the alliance's tag once signed in. */
  subtitle?: string;
  /** The account button (AccountSheet), once signed in. */
  account?: ReactNode;
  /** The workspace, once signed in, for its icon. */
  slug?: string;
  /** Signed in: the destinations with `current` open (and `view` inside it), and the first-use cards;
   * `on`: the features on for the workspace, so a turned-off destination is left out (D126). */
  tabs?: {
    slug: string;
    current: TabId | null;
    view?: DeskView;
    waiting: Waiting;
    on: ReadonlySet<Feature>;
  };
  /** The page is laid out on the layout components (D122): the full width, not the 960 px fallback. */
  wide?: boolean;
  children: ReactNode;
}) {
  const seen = !tabs || (await cookies()).get(WORKSPACE_INTRO_COOKIE)?.value === "1";
  return (
    <AppShell
      lang={language}
      barClass="bg-burgundy text-wax-paper"
      bar={
        <HeaderBar
          language={language}
          t={t}
          title={title ?? t["app.name"]}
          subtitle={subtitle}
          account={account}
          slug={slug}
          help={tabs && <FirstUse t={t} seen={seen} />}
        />
      }
      legacyWidth={!wide}
      {...(tabs && {
        tabs: (
          <Tabs t={t} slug={tabs.slug} current={tabs.current} waiting={tabs.waiting} on={tabs.on} />
        ),
        rail: <SideNav t={t} {...tabs} wide={false} />,
        sidebar: <SideNav t={t} {...tabs} wide />,
      })}
    >
      {children}
    </AppShell>
  );
}

/** A deletion's date in the officer's language: "December 3, 2026" (UTC, as the daily job counts it). */
export function deletionDate(at: Date, language: WorkspaceLanguage): string {
  return dateWords(language, "UTC").withYear(at);
}

/**
 * The 14 days before the workspace is deleted (D125), on every desk and board page: the date, and for an
 * officer "Cancel the deletion". Nothing when no deletion is asked.
 */
export function DeletionNotice(props: {
  slug: string;
  purgeAfter: Date | null;
  officer: boolean;
  t: WorkspaceDictionary;
  language: WorkspaceLanguage;
}) {
  const { t, purgeAfter } = props;
  if (!purgeAfter) return null;
  const date = deletionDate(purgeAfter, props.language);
  const words = {
    line: fill(t[props.officer ? "deletion.banner" : "deletion.board"], { date }),
    more: props.officer ? t["deletion.more"] : "",
    cancel: t["deletion.cancel"],
    cancelled: t["deletion.cancelled"],
    failed: t["deletion.failed"],
  };
  return <DeletionBanner slug={props.slug} words={words} officer={props.officer} />;
}

/**
 * The frame once signed in: the alliance's tag, the account button, the tabs with the
 * count of screenshot drafts waiting for review on Home (`waiting`, read by the page in its own
 * database read), and the read status bar under the page head (D135: the frame's only connection, streamed
 * in its own Suspense boundary so the page never waits for it).
 */
export function SignedInFrame({
  access,
  language,
  t,
  current: at,
  waiting,
  wide = false,
  keyShown = false,
  readStatus,
  children,
}: {
  access: WorkspaceAccess;
  language: WorkspaceLanguage;
  t: WorkspaceDictionary;
  /** The open destination, or one of its views (its destination is open, and the view marked); null on a
   * page that is none of them (Alliance settings, Start here), so no tab claims to be the page (issue 585). */
  current: TabId | DeskView | null;
  waiting: Waiting;
  /** Laid out for the wider widths (D122); see `Frame`. */
  wide?: boolean;
  /** The page shows the tracker key's state itself (Home's key card, Alliance settings): the read status
   * bar leaves out the lines that say the same (D135). */
  keyShown?: boolean;
  /** The read status bar; false on the desk's not-found, which Next renders with every desk page (issue 1204). */
  readStatus?: boolean;
  children: ReactNode;
}) {
  const view = at !== null && at in VIEW_TAB ? (at as DeskView) : undefined;
  const current = view ? VIEW_TAB[view] : (at as TabId | null);
  const { alliance } = access;
  const tag = alliance?.tag ?? alliance?.name;
  const person = analyticsPerson(getEnv(), {
    userId: access.user.id,
    tier: "officer",
    slug: access.slug,
    alliance,
    language,
  });
  return (
    <SignedOutProvider slug={access.slug} text={t["signedOut.text"]} link={t["signedOut.link"]}>
      <Frame
        language={language}
        t={t}
        slug={access.slug}
        tabs={{
          slug: access.slug,
          current,
          waiting,
          on: access.features.on,
          ...(view && { view }),
        }}
        account={<Account access={access} language={language} t={t} />}
        wide={wide}
        {...(tag && { subtitle: tag })}
      >
        {person && <AnalyticsPerson {...person} />}
        <DeletionNotice
          slug={access.slug}
          purgeAfter={access.purgeAfter}
          officer
          t={t}
          language={language}
        />
        <ReadOnlyLine readOnly={access.readOnly} t={t} />
        <ReadStatusSlot
          shown={readStatus}
          access={access}
          t={t}
          language={language}
          keyShown={keyShown}
        />
        <FootRoom feedback={!access.readOnly}>{children}</FootRoom>
        <DeskFeedback access={access} language={language} t={t} />
      </Frame>
    </SignedOutProvider>
  );
}

/**
 * D181: a read-only seat's line at the top of every desk page. Its `data-seat` hides every control marked
 * `data-write` on the page, the header and its sheets included (app/globals.css); the server refuses them
 * whatever the page shows.
 */
function ReadOnlyLine({ readOnly, t }: { readOnly: boolean; t: WorkspaceDictionary }) {
  if (!readOnly) return null;
  return (
    <p
      data-seat="read-only"
      className="mb-4 border-l-4 border-plum bg-paper py-2 pl-3 text-body-sm"
    >
      <strong>{t["seat.banner.head"]}</strong> {t["seat.banner.body"]}
    </p>
  );
}

/**
 * Issue 1150: the page with the Feedback footer's height (`--page-foot`), so a sticky pane (MasterDetail) may
 * reach over the footer at the very end of the page instead of being pushed up past its title.
 */
function FootRoom({ feedback, children }: { feedback: boolean; children: ReactNode }) {
  return (
    <div
      className="contents"
      style={feedback ? { ["--page-foot" as string]: FEEDBACK_FOOT } : undefined}
    >
      {children}
    </div>
  );
}

/** "Send feedback" (D157): not for a read-only seat, whose every write is refused (D181). */
function DeskFeedback(props: {
  access: WorkspaceAccess;
  language: WorkspaceLanguage;
  t: WorkspaceDictionary;
}) {
  if (props.access.readOnly) return null;
  return <Feedback slug={props.access.slug} area="desk" language={props.language} t={props.t} />;
}

/** The read status bar in its own Suspense boundary, unless the frame leaves it out (`shown` false). */
function ReadStatusSlot({
  shown = true,
  ...bar
}: { shown: boolean | undefined } & Parameters<typeof ReadStatusLine>[0]) {
  if (!shown) return null;
  return (
    <Suspense fallback={null}>
      <ReadStatusLine {...bar} />
    </Suspense>
  );
}

/**
 * The read status bar (D135): its own database read, streamed after the page, on the `access` the page's
 * requireWorkspace gave. Nothing when no read has anything to say.
 */
async function ReadStatusLine({
  access,
  t,
  language,
  keyShown,
}: {
  access: WorkspaceAccess;
  t: WorkspaceDictionary;
  language: WorkspaceLanguage;
  keyShown: boolean;
}) {
  // A failed read renders nothing and logs a code (`frameReadStatus`): never the desk page's error.
  const status = await frameReadStatus(access, t, new Date(), language);
  if (!status?.lines.some((l) => !(keyShown && l.keyCard))) return null;
  const words = {
    label: t["status.label"],
    more: t["status.more"],
    settings: t["status.key.link"],
    raidPrep: t["status.shield.link"],
  };
  return <ReadStatusBar slug={access.slug} initial={status} words={words} keyShown={keyShown} />;
}

/**
 * The officer's account button and sheet, with their own rows: Your settings and Alliance settings. The
 * sheet needs JavaScript; without it the link to Alliance settings is in the header, as it was.
 */
function Account({
  access,
  language,
  t,
}: {
  access: WorkspaceAccess;
  language: WorkspaceLanguage;
  t: WorkspaceDictionary;
}) {
  const { slug, alliance } = access;
  const name = access.user.displayName ?? "";
  // D124: the alliance's own settings (the tracker key), apart from the officer's own.
  const settings = `/w/${slug}/settings`;
  return (
    <>
      <noscript>
        <a href={settings} className="inline-flex min-h-11 items-center px-2 underline">
          {t["settings.link"]}
        </a>
      </noscript>
      <AccountSheet
        slug={slug}
        t={accountWords(t)}
        language={language}
        name={name}
        who={fill(t["shell.signedIn"], { name: isolate(name) })}
        alliance={[alliance?.tag, alliance?.name].filter(Boolean).join(" · ")}
      >
        {!access.readOnly && <ProfileSheet slug={slug} t={t} language={language} name={name} />}
        <AccountLink href={settings}>{t["settings.link"]}</AccountLink>
      </AccountSheet>
    </>
  );
}
