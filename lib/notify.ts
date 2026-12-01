// Discord notifications (plan Phase 6 "Notifications"): a public channel in the public pages' words
// and a private admin channel in /admin's. Both are optional and skip silently when unset. Callers
// send only after the snapshot row is final. Messages carry alliance tags and names, counts and links:
// never member names, never secrets (plan §12.3). Text lives in lib/copy-discord.ts.
import type { RunSummary } from "./collector";
import { topMovers } from "./compute";
import { copy } from "./copy";
import {
  escapeDiscord,
  MINUS,
  percentFormat,
  shareText,
  sign,
  signedCompact,
  type DiscordClock,
} from "./discord-format";
import { sendOrEdit as send } from "./discord-send";
import type { Env } from "./env";
import type { KillsAlliance, KillsResult } from "./kills";
import { placeText, topAllianceGains } from "./kills-shown";
import type { TurnoutLists } from "./queries";
import type { WindowGaps } from "./queries/window-gaps";
import type { Verdict } from "./rehearsal";
import type { SnapshotPhase } from "./repo";
import { trackerTimes } from "./tracker-time";
import { fill } from "./words";

export { discordClock, escapeDiscord, type DiscordClock } from "./discord-format";
export { quotaReportMessage, type QuotaReport } from "./notify-quota";

/** The public message's parts: the status chip as the title, the lines under it, the event page. */
export interface PublicMessage {
  title: string;
  url: string;
  description?: string;
}

/** The event picture's file name in the message (D58). */
export const EVENT_IMAGE_FILE = "event.png";

/**
 * `messageId`: the id of this event's message in the channel (D31). With one the message is edited
 * in place; without one, or when Discord no longer has it, a new message is posted. The result is
 * the id to store, or null when Discord returned none (the next phase then posts again).
 */
export interface Notifier {
  /** `image`: the event's picture (D58), attached under the text; null sends the text alone. */
  public(
    message: PublicMessage,
    messageId?: string | null,
    image?: Uint8Array<ArrayBuffer> | null,
  ): Promise<string | null>;
  /** `test`: an is_test event (plan Phase 6): the line starts with `[rehearsal]`; `manual`: `[manual]`. */
  admin(
    content: string,
    options?: { test?: boolean; manual?: boolean; messageId?: string | null },
  ): Promise<string | null>;
}

type NotifyEnv = Pick<
  Env,
  "NOTIFY_WEBHOOK_PUBLIC" | "NOTIFY_WEBHOOK_ADMIN" | "NOTIFY_ADMIN_MENTION"
>;

const DISCORD_MAX_CONTENT = 2000;

// No `username`: Discord shows the name and avatar the owner gave each webhook (owner, 2026-11-05).
export function createNotifier(env: NotifyEnv, fetchFn: typeof fetch): Notifier {
  const mention = env.NOTIFY_ADMIN_MENTION;
  const roleId = mention?.startsWith("role:") ? mention.slice("role:".length) : null;
  const userId = mention && !roleId ? mention : null;
  const prefix = roleId ? `<@&${roleId}> ` : userId ? `<@${userId}> ` : "";
  // Only the configured id can ever be pinged; @everyone and @here never resolve.
  const adminMentions = roleId
    ? { parse: [], roles: [roleId] }
    : userId
      ? { parse: [], users: [userId] }
      : { parse: [] };

  return {
    // Plain text and the picture, no embed and so no frame around it (owner, 2026-11-09, D58). The
    // empty lists clear what an earlier phase left: an old embed, or a picture this phase could not redraw.
    public: (message, messageId, image) =>
      send(
        fetchFn,
        env.NOTIFY_WEBHOOK_PUBLIC,
        {
          content: publicText(message).slice(0, DISCORD_MAX_CONTENT),
          embeds: [],
          attachments: image
            ? [{ id: 0, filename: EVENT_IMAGE_FILE, description: copy.discord.image.alt }]
            : [],
          allowed_mentions: { parse: [] },
        },
        messageId,
        image ? { name: EVENT_IMAGE_FILE, data: image } : undefined,
      ),
    admin: (content, options) =>
      send(
        fetchFn,
        env.NOTIFY_WEBHOOK_ADMIN,
        {
          content:
            `${prefix}${options?.test ? `${copy.discord.admin.test} ` : options?.manual ? `${copy.discord.admin.manual} ` : ""}${content}`.slice(
              0,
              DISCORD_MAX_CONTENT,
            ),
          allowed_mentions: adminMentions,
        },
        options?.messageId,
      ),
  };
}

/** `[NSE] Natural Selection`; the union id when the row has neither. */
export const allianceLabel = (a: { unionId: number; tag: string | null; name?: string | null }) =>
  [a.tag !== null ? `[${escapeDiscord(a.tag)}]` : null, a.name && escapeDiscord(a.name)]
    .filter(Boolean)
    .join(" ") || String(a.unionId);

type State = RunSummary["status"];
/** Run states in the admin message, the same words as /admin. */
export const STATE_WORD: Record<State, string> = {
  complete: copy.status.done,
  partial: copy.status.partial,
  failed: copy.status.failed,
};
export const STATE_ICON: Record<State, string> = { complete: "✓", partial: "⚠", failed: "✗" };

/** One alliance row of a snapshot, as lib/queries getEventDetail returns it. */
export interface PublicAlliance {
  unionId: number;
  tag: string | null;
  name: string | null;
  isFresh: boolean;
  failed: boolean;
  totalPower: number | null;
  totalKills: number | null;
}

export interface PublicContext {
  clock: DiscordClock;
  /** `/events/<id>`: the same event next week too, unlike `/`. */
  eventUrl: string;
  finishedAt: Date;
  /** The after snapshot's due time when this was the before snapshot; null otherwise. */
  nextAt: Date | null;
  /**
   * This snapshot's rows, and the before snapshot's when this is the after one. Null when the event
   * detail could not be read: the count, stale and movers lines are then left out, not zeros.
   */
  alliances: PublicAlliance[] | null;
  before: PublicAlliance[] | null;
  /** A manual round's name: the message says it is a manual round (D28). Null for a scheduled event. */
  roundName?: string | null;
  /** When the before snapshot finished, on the after message: it shows the whole event (D31). */
  beforeAt?: Date | null;
  /** The event picture goes with the text (D58): it shows the top gains, so the text leaves them out. */
  image?: boolean;
  /** The After's members-with-kills-gained lists (#271); null or left out when the event has none. */
  turnout?: TurnoutLists | null;
  /** The event's windows that are missing or incomplete (D160); none or left out for most events. */
  gaps?: WindowGaps | undefined;
  /** The event has several windows: the message says what its turnout and gains count (D15). */
  several?: boolean | undefined;
  /** D173's kills gained from Start to End (`D173_FIGURES_ON`); undefined keeps today's kills gains. */
  gains?: KillsResult | null | undefined;
  /** A Start read after the event or its window began (issue 1123, lib/late-start.ts): one line each. */
  late?: string[] | undefined;
}

const MOVERS = 3;
export const usable = (a: PublicAlliance) => a.isFresh && !a.failed;

/**
 * The top gains of one metric, ranked by compute.topMovers (D53): an alliance with a stale, failed or
 * missing side is out. The message's lines and the event picture both read this one ranking. Kills with
 * `gains` (D173): the alliances' known kills gained, by place (`topAllianceGains`), with no percent; the place
 * goes on every line, since a range of places can put a smaller gain above a larger one.
 */
export function topGains(
  alliances: readonly PublicAlliance[],
  before: readonly PublicAlliance[],
  metric: "power" | "kills",
  gains?: KillsResult | null,
): {
  row: { a: PublicAlliance };
  rank: number;
  place?: string;
  delta: number;
  base: number | null;
}[] {
  if (metric === "kills" && gains !== undefined) {
    const own = new Map(alliances.map((a) => [a.unionId, a]));
    const rowOf = ({ unionId, tag, name }: KillsAlliance) => ({
      a: own.get(unionId) ?? {
        unionId,
        tag,
        name,
        isFresh: true,
        failed: false,
        totalPower: null,
        totalKills: null,
      },
    });
    return topAllianceGains(gains, MOVERS, rowOf).map((g) => ({
      ...g,
      place: placeText(g.place),
    }));
  }
  const was = new Map(before.map((a) => [a.unionId, a]));
  const side = (a: PublicAlliance) => ({ ...a, isFresh: usable(a) });
  const rows = alliances.map((a) => {
    const b = was.get(a.unionId);
    return { a, before: b ? side(b) : null, after: side(a) };
  });
  return topMovers(rows, metric, MOVERS, "gain");
}

/** The top gains of one metric: `[OGs] OldGrandmas ▲ +85.8M (+2.0%)`; D173's kills with their place first,
 * `#1–2 [OGs] OldGrandmas ▲ +1.2M`. */
function movers(ctx: PublicContext, metric: "power" | "kills"): string[] {
  const gains = topGains(ctx.alliances ?? [], ctx.before ?? [], metric, ctx.gains);
  return gains.map(({ row, delta, base, place }) => {
    const pct = base ? ` (${sign(delta)}${percentFormat.format(delta / base)})` : "";
    const at = place === undefined ? "" : `#${place} `;
    return `${at}${allianceLabel(row.a)} ▲ ${signedCompact(delta)}${pct}`;
  });
}

/** A heading and its top gains, or nothing when no alliance gained; D173's kills with the End's tracker times
 * under the heading. */
function moverBlock(ctx: PublicContext, heading: string, metric: "power" | "kills"): string[] {
  const top = movers(ctx, metric);
  const times =
    metric === "kills"
      ? trackerTimes(ctx.gains?.toAt, { day: ctx.clock.day, hhmm: ctx.clock.time })
      : null;
  const at = times ? [fill(copy.discord.public.killsAt, { times })] : [];
  return top.length > 0 ? [heading, ...at, ...top] : [];
}

/** The leading alliance by members with kills gained (#271), or nothing when the event has no turnout. */
function turnoutLine(ctx: PublicContext): string[] {
  const lead = ctx.turnout?.withKills[0];
  if (!lead) return [];
  return [
    fill(copy.discord.public.turnout, {
      alliance: allianceLabel({ unionId: lead.unionId, tag: lead.tag }),
      share: shareText(lead.gainers, lead.n),
    }),
  ];
}

/** The missing windows, then each incomplete or interrupted one; none for most events (D160). */
const gapLines = ({ missingWindows: lost, partialWindows }: WindowGaps = {}): string[] => [
  ...(lost ? [fill(copy.discord.public.windowsMissing, { n: lost.join(", ") })] : []),
  ...(partialWindows ?? []).map((n) => fill(copy.discord.public.windowsPartial, { n })),
];
/** The turnout and, without a picture, the top gains, with what they count when the event has several
 * windows (D15). */
function gainLines(ctx: PublicContext): string[] {
  const t = copy.discord.public;
  const lines = turnoutLine(ctx);
  if (ctx.before && !ctx.image)
    lines.push(...moverBlock(ctx, t.might, "power"), ...moverBlock(ctx, t.kills, "kills"));
  return ctx.several && lines.length > 0 ? [...lines, copy.killsRange.windows] : lines;
}

/** The public message: the status chip as the title, counts, the next update or the top gains. */
export function publicSnapshotMessage(summary: RunSummary, ctx: PublicContext): PublicMessage {
  const t = copy.discord.public;
  // The page's status chip (app/_ui/Status.tsx): the icon says partial; the stale line names who.
  const chip = summary.status === "failed" ? copy.status.lastFailed : copy.status.lastUpdated;
  const title = `${STATE_ICON[summary.status]} ${fill(chip, { time: ctx.clock.at(ctx.finishedAt) })}`;
  const lines: string[] = ctx.roundName
    ? [fill(t.manual, { name: escapeDiscord(ctx.roundName) })]
    : [];
  lines.push(...gapLines(ctx.gaps));
  if (ctx.beforeAt) lines.push(fill(t.start, { time: ctx.clock.at(ctx.beforeAt) }));
  lines.push(...(ctx.late ?? []));
  if (summary.status !== "failed" && ctx.alliances) {
    const bad = ctx.alliances.filter((a) => !usable(a));
    lines.push(
      fill(t.alliances, { good: ctx.alliances.length - bad.length, total: ctx.alliances.length }),
    );
    if (bad.length > 0) {
      lines.push(fill(t.stale, { n: bad.length, list: bad.map(allianceLabel).join(", ") }));
    }
    lines.push(...gainLines(ctx));
  }
  if (ctx.nextAt) lines.push(fill(copy.status.next, { time: ctx.clock.at(ctx.nextAt) }));
  return {
    title,
    url: ctx.eventUrl,
    ...(lines.length > 0 ? { description: lines.join("\n") } : {}),
  };
}

/** The public message as Discord text: the bold title, its lines, then the event page's link. */
const publicText = (m: PublicMessage) =>
  [
    fill(copy.discord.public.title, { title: m.title }),
    m.description,
    fill(copy.discord.public.eventLink, { url: m.url }),
  ]
    .filter(Boolean)
    .join("\n");

export interface AdminContext {
  clock: DiscordClock;
  /** A sample (D69) is named by its slot, which is its `scheduledAt`. */
  phase: SnapshotPhase;
  runUrl: string;
  scheduledAt: Date;
  startedAt: Date;
  finishedAt: Date;
  logWriteFailures: number;
  /** A manual round's name: it has no schedule, so the "due" line is left out (D28). */
  roundName?: string | null;
}

export function adminSnapshotMessage(summary: RunSummary, ctx: AdminContext): string {
  const t = copy.discord.admin;
  const lagMin = Math.round((ctx.startedAt.getTime() - ctx.scheduledAt.getTime()) / 60_000);
  const manual = ctx.roundName != null;
  const lines = [
    fill(manual ? t.manualRun : t.run, {
      icon: STATE_ICON[summary.status],
      name: escapeDiscord(ctx.roundName ?? ""),
      phase:
        ctx.phase === "sample"
          ? fill(copy.admin.sample, { at: ctx.clock.time(ctx.scheduledAt) })
          : copy.admin.phase[ctx.phase],
      state: STATE_WORD[summary.status],
      at: ctx.clock.stamp(ctx.finishedAt),
    }),
    ...(manual
      ? []
      : [
          fill(t.due, {
            at: ctx.clock.stamp(ctx.scheduledAt),
            lag: lagMin < 0 ? `${MINUS}${-lagMin} min` : fill(t.lag, { n: lagMin }),
          }),
        ]),
    fill(t.usage, {
      calls: summary.callsUsed,
      left: summary.quotaRemainingAfter ?? t.unknown,
      seconds: (summary.durationMs / 1000).toFixed(1),
    }),
  ];
  if (summary.error) lines.push(fill(t.error, { error: summary.error }));
  for (const f of summary.failed) {
    lines.push(fill(t.failed, { alliance: allianceLabel(f), error: f.error }));
  }
  if (summary.stale.length > 0) {
    lines.push(fill(t.stale, { list: summary.stale.map(allianceLabel).join(", ") }));
  }
  if (ctx.logWriteFailures > 0) lines.push(fill(t.logFailures, { n: ctx.logWriteFailures }));
  lines.push(fill(t.runLink, { id: summary.snapshotId, url: ctx.runUrl }));
  return lines.join("\n");
}

/** The event's one admin message (D31): its name, then a block per phase run so far, then the verdict. */
export function adminEventMessage(name: string, blocks: string[]): string {
  return [fill(copy.discord.admin.eventHeader, { name: escapeDiscord(name) }), ...blocks].join(
    "\n\n",
  );
}

/** Plan §3.1: the verdict (the `[rehearsal]` prefix is the notifier's), one ✓/✗ line per check. */
export function rehearsalVerdictMessage(verdict: Verdict, at: string, runsUrl: string): string {
  const t = copy.discord.admin;
  const r = copy.admin.rehearsal;
  return [
    fill(t.verdict, { icon: verdict.pass ? r.pass : r.fail, at }),
    ...verdict.lines.map((l) => `${l.ok ? "✓" : "✗"} ${l.text}`),
    fill(t.runsLink, { url: runsUrl }),
  ].join("\n");
}

/** A scheduled rehearsal that may not run; the reason in /admin's words. */
export function rehearsalSkippedMessage(
  reason: "event-day" | "before-real" | "real-running" | "pending",
  at: string,
): string {
  const words = copy.admin.run.refusals[`rehearsal_${reason.replace("-", "_")}`] ?? reason;
  return fill(copy.discord.admin.skipped, { at, reason: words });
}

export const pinLockedMessage = (n: number): string => fill(copy.discord.admin.pinLocked, { n });

/** The tick-silence alert (D45): minutes since the last tick and its time, or none recorded. */
export function tickSilenceMessage(last: { min: number; at: string } | null): string {
  const t = copy.discord.admin;
  return last ? fill(t.tickSilence, last) : t.tickNone;
}
