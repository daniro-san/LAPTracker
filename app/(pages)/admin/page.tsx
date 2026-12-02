// /admin (plan Phase 4, #91): "Needs you" first (issue 585, F11: what waits on the owner, with counts and
// where each is done), then Status, facts only (quota, what runs, the next scheduled run, the last result);
// "Run something now" holds every action with its cost; the last rehearsal; the schedule as read-only
// reference; the workspaces. Under "Needs you", a page index of every section (issue 915). Dates in the
// glossary's date words, English (D48), "ST" after each server time (issue 915), no UTC twin.

import { AdminActions } from "@/app/_ui/admin/AdminActions";
import { adminClock, AdminShell, errorsLastDay } from "@/app/_ui/admin/AdminShell";
import { FoughtCard } from "@/app/_ui/admin/FoughtCard";
import { KvkCard } from "@/app/_ui/admin/KvkCard";
import { needsYou } from "@/app/_ui/admin/needs-you";
import { AdminSection, Fact, StateChip } from "@/app/_ui/admin/parts";
import { Rehearsal } from "@/app/_ui/admin/Rehearsal";
import { NeedsYou, QuotaFact, TickFact } from "@/app/_ui/admin/StatusFacts";
import { TrackedCard } from "@/app/_ui/admin/TrackedCard";
import {
  eventWord,
  phaseWord,
  runWord,
  roundView,
  seconds,
  settledRun,
  stateWord,
  currentView,
  dailyView,
  watchViews,
} from "@/app/_ui/admin/words";
import { alliancesOf, readWorkspaces, Workspaces } from "@/app/_ui/admin/Workspaces";
import type { Clock } from "@/app/_ui/format";
import { isAdmin } from "@/lib/admin-session";
import { Chip } from "@/lib/brand/components/Chip";
import { FactList } from "@/lib/brand/components/FactList";
import { PageIndex } from "@/lib/brand/components/layout/PageIndex";
import { TextLink } from "@/lib/brand/components/TextLink";
import { offsetLabel } from "@/lib/calendar-time";
import { copy } from "@/lib/copy";
import { dailyReadEndsInDay } from "@/lib/daily-read";
import { getEnv, type Env } from "@/lib/env";
import { withPageDb } from "@/lib/page";
import { ownerTodo } from "@/lib/patch-notes";
import { listRuns, type recentTicks } from "@/lib/queries/admin";
import { kvkWithoutTags } from "@/lib/queries/admin-kvk";
import { loadAdminPage } from "@/lib/queries/admin-page";
import { countWaitingRequests } from "@/lib/queries/alliance-invites";
import { isGeneratedName, lastOccurrence, nextEvent } from "@/lib/schedule";
import { fill } from "@/lib/words";

const t = copy.admin;
const st = t.status;

/** "every Friday, 20:00 ST" for each "fri 20:00" slot of a weekly env value. */
function weekly(slots: string, env: Env, clock: Clock): string {
  const dayName = new Intl.DateTimeFormat("en", {
    weekday: "long",
    timeZone: env.SERVER_TZ,
  });
  return slots
    .split(",")
    .filter((slot) => slot.trim() !== "")
    .map((slot) => {
      const at = lastOccurrence(slot, new Date(), env);
      return fill(t.schedule.weekly, {
        day: dayName.format(at),
        time: clock.time(at),
      });
    })
    .join(" · ");
}

type Run = Awaited<ReturnType<typeof listRuns>>[number];
type Tick = Awaited<ReturnType<typeof recentTicks>>[number];

function Status({
  quota,
  running,
  next,
  recent,
  ticks,
  now,
  clock,
}: {
  quota: { remaining: number | null; at: Date } | null;
  now: Date;
  running: ReturnType<typeof watchViews>["running"];
  next: { phase: "before" | "after"; at: Date; event: string; eventAt: Date } | undefined;
  recent: Run[];
  ticks: Tick[];
  clock: Clock;
}) {
  const last = recent[0];
  const durations = recent.flatMap((r) =>
    r.durationMs === null ? [] : [fill(t.runs.seconds, { n: seconds(r.durationMs) })],
  );
  return (
    <AdminSection id="status" title={st.title}>
      <div className="grid sm:grid-cols-2 sm:gap-x-6 sm:gap-y-5">
        <QuotaFact quota={quota} now={now} clock={clock} />
        <Fact
          label={st.running}
          value={
            running.length === 0
              ? st.nothing
              : running.map((r) => `${r.phase} · ${r.event}`).join(", ")
          }
          chip={running[0] && <StateChip status="running">{running[0].startedText}</StateChip>}
          note={running.length > 0 ? t.run.live.note : undefined}
        />
        {next && (
          <Fact
            label={st.next}
            value={fill(st.nextValue, { phase: phaseWord(next.phase), at: clock.stamp(next.at) })}
            note={
              isGeneratedName(next.event)
                ? fill(st.nextNoteDated, { at: clock.stamp(next.eventAt) })
                : fill(st.nextNote, { event: next.event, at: clock.stamp(next.eventAt) })
            }
          />
        )}
        <Fact
          label={st.last}
          value={last ? `${eventWord(last, clock)} · ${runWord(last, clock)}` : st.noRun}
          chip={
            last && (
              <StateChip status={last.status}>
                {stateWord(last.status)}
                {last.finishedAt && ` ${clock.hhmm(last.finishedAt)}`}
              </StateChip>
            )
          }
          note={last && <LastRunNote id={last.id} durations={durations} />}
        />
        <TickFact ticks={ticks} now={now} clock={clock} />
      </div>
    </AdminSection>
  );
}

/** "Open" to the last run (no prefetch: the run watch's refreshes would fetch it again, issue 521). */
function LastRunNote({ id, durations }: { id: number; durations: string[] }) {
  return (
    <>
      <TextLink
        href={`/admin/runs/${id}`}
        prefetch={false}
        className="inline-flex min-h-11 items-center"
      >
        {st.open}
      </TextLink>
      {durations.length > 0 && (
        <span className="block tabular-nums">
          {fill(t.runs.recent, { n: durations.length, list: durations.join(" · ") })}
        </span>
      )}
    </>
  );
}

/** The effective schedule, as read from the environment: reference, not controls. */
function Schedule({
  env,
  next,
  clock,
}: {
  env: Env;
  next: ReturnType<typeof nextEvent>;
  clock: Clock;
}) {
  const s = t.schedule;
  return (
    <AdminSection
      id="schedule"
      title={s.title}
      help={s.help}
      aside={<Chip tone="muted">{s.reference}</Chip>}
    >
      <FactList
        items={[
          // The offset, never the IANA id: "Etc/GMT+2" reads as the opposite sign (issue 585 batch 4).
          {
            label: s.timeZone,
            value: fill(t.time.offset, {
              offset: offsetLabel(env.SERVER_TZ, next.eventAtUtc.getTime()),
            }),
          },
          { label: s.nextEvent, value: clock.stamp(next.eventAtUtc) },
          { label: phaseWord("before"), value: clock.stamp(next.beforeAt) },
          { label: phaseWord("after"), value: clock.stamp(next.afterAt) },
          { label: s.grace, value: fill(s.graceValue, { min: env.SNAPSHOT_WINDOW_MIN }) },
          { label: s.quotaCheck, value: weekly(env.QUOTA_CHECK_AT, env, clock) },
          {
            label: s.rehearsals,
            value:
              env.REHEARSAL_AT === ""
                ? s.rehearsalsOff
                : fill(s.rehearsalsValue, {
                    at: weekly(env.REHEARSAL_AT, env, clock),
                    keep: env.REHEARSAL_KEEP,
                  }),
          },
        ]}
      />
    </AdminSection>
  );
}

/** /admin's sections under the index, in page order (issue 915); Activity sits under Alliances. */
const SECTIONS = [
  { id: "status", label: st.title },
  { id: "run", label: t.run.title },
  { id: "rehearsal", label: t.rehearsal.title },
  { id: "kvk", label: t.kvk.title },
  { id: "fought", label: t.fought.title },
  { id: "tracked", label: t.tracked.title },
  { id: "schedule", label: t.schedule.title },
  { id: "alliances", label: t.workspaces.alliances.title },
  { id: "workspaces", label: t.workspaces.title },
  { id: "new-alliances", label: t.invites.title },
  { id: "squads", label: t.workspaces.squads.title },
  { id: "discord", label: t.workspaces.command.title },
];

function OnThisPage() {
  return (
    <AdminSection id="on-this-page" title={t.index}>
      <PageIndex items={SECTIONS} attentionWord={t.needs.attention} />
    </AdminSection>
  );
}

/** The first Before or After, of the current event and then the next, that is still ahead. */
function nextRunOf<E extends ReturnType<typeof nextEvent>>(current: E, next: E, now: Date) {
  return [
    { phase: "before" as const, at: current.beforeAt, event: current },
    { phase: "after" as const, at: current.afterAt, event: current },
    { phase: "before" as const, at: next.beforeAt, event: next },
    { phase: "after" as const, at: next.afterAt, event: next },
  ].find((c) => c.at > now);
}

export default async function AdminPage() {
  // Session first (issue 218): locked, the PIN card and no database read.
  if (!(await isAdmin())) return <AdminShell section="/admin" title={t.title} />;
  const env = getEnv();
  const now = new Date();
  const next = nextEvent(now, env);
  const [
    [current, rehearsal, quota, manual, running, runs, row, ticks, daily, cleanups, windowGaps],
    clock,
    ws,
    requests,
    errors,
    kvkNoTags,
  ] = await Promise.all([
    withPageDb((db) => loadAdminPage(db, now, env)),
    adminClock(),
    readWorkspaces(now),
    withPageDb(countWaitingRequests),
    errorsLastDay(),
    withPageDb((db) => kvkWithoutTags(db, now, env)),
  ]);
  // A run left running past RUN_STALE_AFTER_MS is not under "Running now", so not "running" anywhere.
  const recent = runs.map((r) => settledRun(r, now));
  const views = watchViews(running, recent[0], daily, now, clock);
  const nextRun = nextRunOf(current, next, now);
  // No Retry that could run past the server reset (D72): the route refuses it too.
  const dailyRetry = dailyReadEndsInDay(now, env) ? dailyView(daily, now, clock) : null;
  const view = alliancesOf(ws, now);
  const needs = needsYou({
    now,
    tick: {
      last: ticks[0]?.startedAt ?? null,
      lastText: ticks[0] ? clock.stamp(ticks[0].startedAt) : null,
    },
    dailyRetry: dailyRetry !== null,
    windowGaps,
    kvkNoTags: kvkNoTags && { server: kvkNoTags.server, dayText: clock.weekday(kvkNoTags.at) },
    requests,
    errors24h: errors,
    cleanups: cleanups.map((c) => ({ ...c, dayText: clock.weekday(c.at) })),
    workspaces: view.alliances,
    deletions: ws.rows.filter((w) => w.deletion).length,
    morningQuota: quota.morning,
    todos: ownerTodo.filter((x) => !x.done).length,
  });
  return (
    <AdminShell section="/admin" title={t.title}>
      <NeedsYou rows={needs} />
      <OnThisPage />
      <Status
        quota={quota.newest}
        running={views.running}
        next={
          nextRun && {
            phase: nextRun.phase,
            at: nextRun.at,
            event: nextRun.event === current && row ? row.name : nextRun.event.name,
            eventAt: nextRun.event.eventAtUtc,
          }
        }
        recent={recent}
        ticks={ticks}
        now={now}
        clock={clock}
      />
      <AdminSection id="run" title={t.run.title} help={t.run.intro}>
        <AdminActions
          beforeAtText={clock.stamp(current.beforeAt)}
          current={currentView(current, row, now, clock)}
          manual={manual && roundView(manual, clock)}
          daily={dailyRetry}
          running={views.running}
        />
      </AdminSection>
      <Rehearsal r={rehearsal} clock={clock} />
      <KvkCard now={now} clock={clock} />
      <FoughtCard now={now} clock={clock} />
      <TrackedCard now={now} clock={clock} />
      <Schedule env={env} next={next} clock={clock} />
      <Workspaces now={now} data={ws} view={view} />
    </AdminShell>
  );
}
