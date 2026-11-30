"use client";

// Alliance settings → Your line on our posts (#713, D156): one fold per post the alliance gets from us (#975),
// closed at first at every width. Its summary names the post and shows its saved line or "No line"; with a
// change, the saved line and then the new one, and any problem: not saved yet, too long, a failed save. The
// line is the officers' own text: in <bdi>, never translated, never captured. Inside: where it goes, the field
// (labelled by the post's name above it), "n of 120 characters" and a live preview of the next post's first
// lines: the line as typed, then our title. One Save for the card (SaveRow, issue 585), outside the folds,
// which sends each changed post in turn and stops at the first refusal, keeping what was typed; that post is
// named beside Save, its fold opens and focus moves to it (to its field when the line was too long). Shown
// only while `post_callouts` is on (D134).
import { useRouter } from "next/navigation";
import { useState } from "react";

import { FIELD } from "@/lib/brand/components/controls";
import { CALLOUT_LIMIT, calloutLength, cleanCallout } from "@/lib/post-callout";
import type { WorkspaceDictionary } from "@/lib/private/dictionary";
import type { CalloutView } from "@/lib/private/post-callouts";
import type { PostKey } from "@/lib/schema-discord";
import { fill } from "@/lib/words";

import { Fold } from "./Fold";
import { FoldNotes, rowRefusal, SaveRow } from "./SaveRow";
import { SIGNED_OUT } from "./SignedOut";

type Lines = Record<PostKey, string>;

const linesOf = (rows: CalloutView[]) =>
  Object.fromEntries(rows.map((r) => [r.post, r.callout])) as Lines;

/** The refusal in words: signed out, too many saves, too long, or anything else. */
function refusal(status: number | undefined, t: WorkspaceDictionary) {
  if (status === 401) return SIGNED_OUT;
  if (status === 429) return t["callouts.rateLimited"];
  if (status === 400) return t["callouts.tooLong"];
  return t["callouts.failed"];
}

/** The card's lines, which differ from what the server has, and Save. */
function useCallouts(slug: string, rows: CalloutView[], t: WorkspaceDictionary) {
  const router = useRouter();
  const [lines, setLines] = useState(() => linesOf(rows));
  const [kept, setKept] = useState(() => linesOf(rows));
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [failure, setFailure] = useState<{ post: PostKey; status: number | undefined } | null>(
    null,
  );
  const changed = rows
    .map((r) => r.post)
    .filter((p) => cleanCallout(lines[p]) !== cleanCallout(kept[p]));
  const change = (post: PostKey, text: string) => {
    setSaved(false);
    setLines((l) => ({ ...l, [post]: text }));
  };
  const save = async () => {
    setBusy(true);
    setFailure(null);
    for (const post of changed) {
      const res = await fetch(`/api/w/${slug}/callouts`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ post, callout: lines[post] }),
      }).catch(() => null);
      if (!res?.ok) {
        setBusy(false);
        setFailure({ post, status: res?.status });
        // The fold opens from code only here, so the officer sees what failed (#975).
        const fold = document.getElementById(`callout-${post}-fold`) as HTMLDetailsElement | null;
        if (fold) fold.open = true;
        const field = res?.status === 400 ? document.getElementById(`callout-${post}`) : null;
        return (field ?? fold?.querySelector("summary"))?.focus();
      }
      const body = (await res.json()) as { callout: string };
      setKept((k) => ({ ...k, [post]: body.callout }));
      setLines((l) => ({ ...l, [post]: body.callout }));
    }
    setBusy(false);
    setSaved(true);
    // The page's "On this page" row counts the lines set.
    router.refresh();
  };
  const error =
    failure &&
    (failure.status === 401
      ? SIGNED_OUT
      : fill(t["save.failedPost"], {
          post: t[`callouts.post.${failure.post}`],
          reason: refusal(failure.status, t),
        }));
  return { lines, kept, change, changes: changed.length, busy, saved, failure, error, save };
}

/** The officers' own line: kept as typed, in its own direction, never translated or captured. */
const Line = ({ text }: { text: string }) => (
  <bdi translate="no" className="ph-no-capture break-words">
    {text}
  </bdi>
);

/** "Saved: {state}" with the line itself, or "No line", in the state's place. */
function Labelled(props: { template: string; line: string; t: WorkspaceDictionary }) {
  const [before, after] = props.template.split("{state}");
  return (
    <span className="block">
      {before}
      {props.line ? <Line text={props.line} /> : props.t["callouts.rowNoLine"]}
      {after}
    </span>
  );
}

/** One post's fold: its summary (name, line, problems), then where it goes, the field, its count and preview. */
function CalloutField(props: {
  row: CalloutView;
  value: string;
  kept: string;
  failed: string | null;
  onChange: (text: string) => void;
  t: WorkspaceDictionary;
}) {
  const { row, value, t } = props;
  const id = `callout-${row.post}`;
  // The line as the server stores and counts it (cleanCallout), so the card and the route agree.
  const line = cleanCallout(value);
  const keptLine = cleanCallout(props.kept);
  const changed = line !== keptLine;
  const length = calloutLength(line);
  const over = length > CALLOUT_LIMIT;
  const summary = (
    <>
      <span id={`${id}-name`} className="block">
        {t[`callouts.post.${row.post}`]}
      </span>
      <span className="block text-body-sm font-normal text-ink">
        {changed ? (
          <>
            <Labelled template={t["save.savedState"]} line={keptLine} t={t} />
            <Labelled template={t["save.afterSave"]} line={line} t={t} />
          </>
        ) : (
          <Labelled template="{state}" line={line} t={t} />
        )}
        {over && <span className="block font-semibold text-seal">{t["callouts.tooLong"]}</span>}
        <FoldNotes changed={changed} failed={props.failed} t={t} />
      </span>
    </>
  );
  return (
    <Fold id={`${id}-fold`} labelledBy={`${id}-name`} className="py-1" wide summary={summary}>
      <div className="pb-3">
        <p id={`${id}-where`} className="text-body-sm text-ink/75">
          {t[`callouts.where.${row.post}`]}
        </p>
        <input
          id={id}
          type="text"
          value={value}
          onChange={(e) => props.onChange(e.target.value)}
          aria-labelledby={`${id}-name`}
          aria-invalid={over || undefined}
          aria-describedby={`${id}-where ${id}-count`}
          autoComplete="off"
          className={`${FIELD} mt-2 text-[16px]`}
        />
        <p
          id={`${id}-count`}
          className={`mt-1 text-body-sm tabular-nums ${over ? "font-semibold text-seal" : "text-ink/75"}`}
        >
          {over ? t["callouts.tooLong"] : fill(t["callouts.count"], { n: length })}
        </p>
        <figure className="mt-2 border-l-2 border-rule pl-3 ph-no-capture">
          <figcaption className="text-label text-ink/75">{t["callouts.preview"]}</figcaption>
          <p className="mt-1 break-words">
            {line || <span className="text-ink/75">{t["callouts.noLine"]}</span>}
          </p>
          <p className="font-semibold">{row.title}</p>
          <p className="text-ink/75">{t["callouts.rest"]}</p>
        </figure>
      </div>
    </Fold>
  );
}

export function PostCallouts(props: {
  slug: string;
  rows: CalloutView[];
  t: WorkspaceDictionary;
  language: string;
}) {
  const { t } = props;
  const { lines, kept, change, changes, busy, saved, failure, error, save } = useCallouts(
    props.slug,
    props.rows,
    t,
  );
  return (
    <section aria-labelledby="callouts" className="drawn-card mt-6 max-w-2xl px-4 py-3">
      <h2 id="callouts" className="font-subhead text-display-sm">
        {t["callouts.head"]}
      </h2>
      <p className="mt-1">{t["callouts.lead"]}</p>
      {props.rows.map((row) => (
        <CalloutField
          key={row.post}
          row={row}
          value={lines[row.post]}
          kept={kept[row.post]}
          failed={
            failure?.post === row.post
              ? rowRefusal(failure.status, t, t["callouts.rowTooLong"])
              : null
          }
          onChange={(text) => change(row.post, text)}
          t={t}
        />
      ))}
      <SaveRow
        changes={changes}
        busy={busy}
        saved={saved}
        error={error}
        onSave={() => void save()}
        t={t}
        language={props.language}
      />
    </section>
  );
}
