// The admin area's text (app/(pages)/admin/*, app/_ui/admin/*), re-exported as `copy.admin` from
// lib/copy.ts. Sentences are allowed here (DESIGN.md: the grandma voice lives in the admin area).
import { DAILY_QUOTA_TEXT } from "./budget";
import { featuresAdminCopy } from "./copy-admin-features";
import { invitesAdminCopy } from "./copy-admin-invites";
import { needsAdminCopy } from "./copy-admin-needs";
import { statusAdminCopy } from "./copy-admin-status";
import { workspacesAdminCopy } from "./copy-admin-workspaces";
import { guideCopy } from "./copy-guide";

export const adminCopy = {
  title: "Admin",
  /** /admin's page index (issue 915): its sections as jump links, under "Needs you". */
  index: "On this page",
  /** The glossary's ST (issue 915): after every server time, spelled out only beside the zone. */
  time: {
    st: "{time} ST",
    zone: "Server time (ST)",
    offset: "{offset}, server time (ST)",
  },
  nav: {
    label: "Admin",
    overview: "Overview",
    runs: "Runs",
    errors: "App errors",
    /** Beside App errors: app_errors rows in the last 24 h, read out in words (issue 585). */
    errorsCount: "{n} in the last 24 h",
    logout: "Log out",
  },
  pin: {
    label: "Admin PIN",
    prompt: "Enter the admin PIN to see this page.",
    changed: "The admin PIN has changed. Enter the new PIN to see this page.",
    expired: "Your admin session has ended. Enter the PIN to see this page.",
    unlock: "Unlock",
    checking: "Checking…",
    wrong: "Wrong PIN.",
    tooMany: "Too many attempts. Wait a few minutes.",
    failed: "Could not check the PIN. Try again.",
    offline: "Could not reach the server. Try again.",
  },
  confirm: { label: "Confirm", yes: "Go ahead", no: "Cancel" },
  /** The two snapshots, named the same on every admin page and button (07c S1). */
  phase: { before: "Before snapshot", after: "After snapshot" },
  /** A sample between them (D69), named by its slot's time. */
  sample: "Sample {at}",
  /** The same snapshots on the 96 px wax seal, where two words do not fit; the button's name is `phase`. */
  seal: { before: "Before", after: "After" },
  /** Run states use the public pages' words (copy.status), plus the one only admin sees. */
  running: "running",
  /** The header's live candle (#91): its word is always shown beside it. */
  live: { on: "Run in progress", off: "Idle" },
  /** "Needs you" (issue 585, F11): what waits on the owner, first on /admin. */
  needs: needsAdminCopy,
  status: statusAdminCopy,
  schedule: {
    title: "Schedule",
    reference: "Read-only",
    help: "When the scheduler takes the real snapshots. Set in the environment.",
    timeZone: "Server time zone",
    nextEvent: "Next event",
    grace: "Grace window",
    graceValue: "A snapshot may start up to {min} min after its due time",
    quotaCheck: "Weekly API quota check",
    weekly: "every {day}, {time}",
    rehearsals: "Rehearsals (test runs)",
    rehearsalsOff: "off",
    rehearsalsValue: "{at} · keeping the last {keep}",
  },
  run: {
    title: "Run something now",
    intro: `The scheduler runs these on its own. Each press uses some of the ${DAILY_QUOTA_TEXT} API calls a day. The cost is on each button.`,
    event: "Target event",
    /** The event the buttons act on: the nearest one until both its snapshots are done, then the next. */
    target: "{date} · {age} · {state}",
    bothDone: "both snapshots done",
    phaseState: "{phase} {state}",
    notTaken: "not taken",
    eventAt: "{at}",
    rename: "Rename",
    renameTitle: "New name",
    renameHelp:
      "Shows on the public pages and in the event list. Discord messages keep the old name.",
    renameSave: "Save name",
    renameLater: "It can be renamed from {at}, when the scheduler sets it up.",
    free: "Free",
    snapshots: {
      title: "Snapshots of the current event",
      before: "Record the numbers before the event.",
      after: "Record the numbers after the event.",
      rehearse: "Practice run on a test event.",
      costOne: "≈ 21 calls",
      costRehearse: "≈ 45 calls",
    },
    rehearse: "Rehearse",
    daily: {
      title: "Daily roster read",
      failed: "Today's read failed at {at}: {error}. API calls used today: {calls}.",
      partial:
        "Today's read closed partly done at {at}: some rosters failed, were stale or were not reached. API calls used today: {calls}.",
      stuck: "Today's read started at {at} and never finished.",
      retry: "Retry",
      cost: "≈ 21 calls",
      confirm:
        "Read every roster again now? About 21 API calls, up to 100 seconds. A roster already read today stays if its new read fails.",
      result:
        "{mark} Daily roster read {status}. API calls used: {calls}. Stale: {stale}. Failed: {failed}.",
    },
    confirmRehearse: "Start a rehearsal? About 45 API calls over about 50 minutes.",
    confirmBefore: "Take the before snapshot now? About 21 API calls, up to a minute.",
    confirmAfter: "Take the after snapshot now? About 21 API calls, up to a minute.",
    /** Both re-reads delete first (`clearAllianceRows`, `clearFailedAllianceRows`), in every event. */
    again:
      "This snapshot is already done. Before taking it again, everything saved in it is deleted: every alliance and its members. If the new read fails, it may not be possible to recover that data, because a later try may be refused or too late. Accept only if this data is wrong and you can lose it. Take it again?",
    staleAgain:
      "{count} alliances in this snapshot are stale. Before they are read again, their saved data is deleted, members included. So is the data of alliances that failed, which are read again too. Fresh alliances are kept. If the new read fails, it may not be possible to recover the deleted data, because a later try may be refused or too late. Stale and failed data can't be used to work out changes. Accept only if you can lose the stale numbers and there is time for the new read to finish. For a Start, it must finish before the event begins. Read them again? About {calls} API calls.",
    live: {
      title: "A run is in progress",
      line: "{phase}, {event}. Started {at}.",
      note: "It ends by itself within about 100 seconds. The buttons stay off until then. This page checks every few seconds.",
      finished: "{mark} {phase} of {event}: {state}.",
      next: "Next scheduled run: {phase}, {at}.",
    },
    running: "Running…",
    offline: "✗ Could not reach the server.",
    notDue: "Not due until {at}.",
    refused: "Refused: {code}.",
    created: "✓ Rehearsal created. The next ticks run it.",
    result:
      "{mark} {phase} {status}. API calls used: {calls}. Stale: {stale}. Failed: {failed}. Snapshot {id}.",
    refusals: {
      snapshot_running: "A run is already in progress.",
      window_over:
        "Window 1 has no End, and window 2 has begun. An End taken now would also count window 2's kills, so none was taken. Window 1 stays without an End, and the pages say so. No saved reading changed.",
      window_closed:
        "Window 2 has begun, so window 1's End can't be taken again: it would also count window 2's kills. What is saved for window 1's End hasn't changed. If it is missing or incomplete, it stays that way, and the affected figures stay blank.",
      retry_too_late:
        "It is too late to take this snapshot again: it would also count time outside its window. What is saved hasn't changed. Anything missing or incomplete can't be recovered, and the affected figures stay blank.",
      run_too_late:
        "It is too late to take this snapshot: it would also count time outside its window, so none was taken. No saved reading changed. This reading can't be recovered, and the figures that need it stay blank.",
      snapshot_taken_over:
        "This run took too long and another run took over its snapshot. Check the newer run on the Runs page before you press again.",
      snapshot_waited_too_long:
        "This run waited too long for an earlier one, so it was refused. Nothing changed: the snapshot and its saved rows are as they were. Try again in at least 5 minutes.",
      event_started:
        "The event has started: a before snapshot read now would count the event's own kills.",
      event_not_found: "That manual event no longer exists.",
      bad_request: "Type a name of up to 80 characters.",
      admin_cannot_post: "An admin-only round cannot post to the public channel.",
      rename_before_run: "Take the before snapshot first, then rename.",
      rehearsal_pending: "A rehearsal is already pending.",
      rehearsal_event_day: "Not on the event day or the day after.",
      rehearsal_before_real: "Too close to the real before snapshot (within 3 hours).",
      rehearsal_real_running: "A real run is in progress.",
      daily_read_too_late: "Too close to the server reset (00:00). This day keeps its gap.",
      daily_read_not_retryable:
        "Today's roster read is complete, has not started, or is already running again.",
      rate_limited: "Too many attempts. Wait a few minutes.",
      pin_locked: "PIN entry is locked for an hour.",
      unauthorized: "Wrong PIN, or the PIN has changed. Press again to enter it.",
    } as Record<string, string>,
  },
  manual: {
    title: "Manual round",
    help: "A round you run yourself: a Before snapshot and an After snapshot, on any days and at any hours you choose. It has no schedule.",
    cost: "Creating a round is free. Each of its snapshots costs about 21 API calls.",
    create: "Start a manual round",
    createTitle: "Options for the new round",
    createNow: "Create round",
    cancel: "Cancel",
    save: "Save changes",
    options: "Change options",
    nameLabel: "Round name",
    nameHelp: "Shows on the public pages.",
    nameLater: "You can rename it after its Before snapshot has run.",
    visibilityLabel: "Who can see this round",
    visibility: {
      admin: "Only me (admin)",
      standalone: "Public, on its own page",
      history: "Public, and part of the history",
    },
    visibilityHelp: {
      admin: "Hidden from every public page. Only you see it here.",
      standalone:
        "Anyone can open it. The “since the last event” changes of other events ignore it.",
      history:
        "Anyone can open it. The “since the last event” changes of later events compare against it.",
    },
    postLabel: "Post to the public Discord channel",
    postHelp: "Posts a message when a snapshot of this round finishes.",
    postOff: "Not available while the round is only for admins.",
    summary: {
      title: "This round",
      name: "Name",
      before: "Before snapshot",
      after: "After snapshot",
      visibility: "Who can see it",
      discord: "Discord post",
      on: "on",
      off: "off",
      calls: "API calls used",
    },
    renamed: "✓ Renamed.",
    saved: "✓ Saved.",
    none: "No manual round yet.",
    notRun: "not run",
    open: "Open on the site",
    confirmBefore: `Take the before snapshot of the manual round now? About 21 of today's ${DAILY_QUOTA_TEXT} API calls, up to a minute.`,
    confirmAfter: `Take the after snapshot of the manual round now? About 21 of today's ${DAILY_QUOTA_TEXT} API calls, up to a minute.`,
    created: "✓ Round created. Nothing has run yet: press Before.",
    /** A phase of the round, in words that say what to do next (#91 item 7). */
    phaseState: {
      none: "Not started: press {seal}",
      running: "Running since {at}",
      complete: "Done {at}",
      partial: "Partly done {at}",
      failed: "Failed: {reason}",
    },
    sealHelp: {
      before: "Record the numbers now.",
      after: "Record them again later.",
    },
    /** A done phase (issue 157): a secondary control instead of the seal; one confirmation, then `force`. */
    again: "Record again",
    againName: "Record the {phase} again",
    againConfirm: `This replaces the {seal} snapshot from {at}. About 21 of today's ${DAILY_QUOTA_TEXT} API calls, up to a minute.`,
    complete: "Round complete",
  },
  rehearsal: {
    title: "Last rehearsal",
    none: "No rehearsal yet. Use “Rehearse” to run one.",
    help: "The result of the last practice run, to check the setup before the real one.",
    checks: "Checks",
    phase: "{phase}: {state} (due {at})",
    notRun: "not run",
    pass: "✓ Pass",
    fail: "✗ Fail",
    /** The verdict chip on /admin: the chip carries the mark as its icon. */
    verdict: { pass: "Pass", fail: "Fail" },
  },
  runs: {
    title: "Runs",
    none: "No runs yet.",
    noneShown: "No runs of this kind yet.",
    help: "Newest first. Open a run to see its calls and its log.",
    show: "Show",
    filters: { all: "All", events: "Events", daily: "Daily reads" },
    daily: "Daily roster read",
    quotaBefore: "{n} left before this read",
    quotaBeforeLabel: "Requests left before",
    dailyRun: "{read} · {day}",
    stopped: "Stopped: {error}",
    started: "started {at}",
    finished: "finished {at}",
    event: "Event",
    startedLabel: "Started",
    finishedLabel: "Finished",
    duration: "Duration",
    callsLabel: "API calls",
    calls: "API calls: {n}",
    quotaLeft: "{n} left after this run",
    seconds: "{n} s",
    rehearsal: "[rehearsal]",
    run: "Run {id}",
    noLogs: "No log lines.",
    /** Alliances of a run whose row was not fresh or failed (the public page marks them `○` and `✗`). */
    problems: {
      title: "Alliances that did not update",
      stale: "stale: the game's data was old",
      failed: "failed: no data",
      tag: { stale: "stale", failed: "failed" },
    },
    deadline: "Stopped at the 100 s deadline",
    recent: "Last {n} runs, newest first: {list}",
    trace: {
      title: "Upstream calls",
      help: "One line per call, in the order they finished.",
      heads: {
        call: "Call",
        seconds: "Seconds",
        http: "HTTP",
        cached: "Cached",
        retries: "Retries",
      },
      quota: "Quota check",
      yes: "yes",
      no: "no",
      slowest: "slowest",
      total: "Total · {n} calls",
      overlap: "Calls run side by side, so the total is longer than the run.",
      cut: "The deadline cut the calls still waiting. They have no line here.",
      none: "No upstream call was logged.",
      log: "Log",
    },
  },
  errors: {
    title: "App errors",
    none: "No errors recorded. Nothing has broken outside a snapshot run.",
    last: "last {at}",
    first: "first {at}",
    digest: "digest {digest}",
    count: "{n}×",
    /** `?w=<slug>` (F34): one workspace's errors. */
    only: "Errors under /w/{slug} only.",
    all: "Show all errors",
    noneFor: "No errors recorded under /w/{slug}.",
  },
  guide: guideCopy,
  workspaces: workspacesAdminCopy,
  features: featuresAdminCopy,
  invites: invitesAdminCopy,
};
