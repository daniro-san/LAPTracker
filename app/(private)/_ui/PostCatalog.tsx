"use client";

// Alliance settings → Posts (#713 part C, D159): the catalog posts the site's owner allows this alliance, each
// off until an officer turns it on. Each post is a fold (#975), closed at first at every width: its summary
// names it and says its next post in plain words ("On: Every Monday, between 00:00 and 01:15 ST, in
// #members.", "Off: nothing is posted.", or in yarn why nothing will go out), and any problem: a change not
// saved yet (what is saved, then what a save changes it to), a title too long, a failed save. Inside: what it
// holds, its switch, its channel, its day, its title (empty: ours) with "n of 80 characters", and the
// language it is written in. Every control has a visible label and is 44 px tall.
// One Save for the card (SaveRow, issue 585), outside the folds, which sends each changed post in turn and
// stops at the first refusal, keeping what was chosen; that post is named beside Save, its fold opens and
// focus moves to it (to its title when the title was too long).
import { useRouter } from "next/navigation";
import { useState } from "react";

import { CheckField } from "@/lib/brand/components/CheckField";
import { FIELD } from "@/lib/brand/components/controls";
import { calloutLength, cleanCallout } from "@/lib/post-callout";
import { POST_CATALOG, POST_TITLE_LIMIT } from "@/lib/post-catalog";
import type { WorkspaceDictionary, WorkspaceLanguage } from "@/lib/private/dictionary";
import type { PostView } from "@/lib/private/post-settings";
import type { CatalogPost, PostChannel } from "@/lib/schema-discord";
import { fill } from "@/lib/words";

import { Fold } from "./Fold";
import { FoldNotes, rowRefusal, SaveRow } from "./SaveRow";
import { SIGNED_OUT } from "./SignedOut";

const LANGUAGES: { code: WorkspaceLanguage; name: string }[] = [
  { code: "en", name: "English" },
  { code: "pt-BR", name: "Português" },
  { code: "fr", name: "Français" },
];

type Values = Pick<PostView, "on" | "channel" | "title" | "language">;
const valuesOf = (r: Values): Values => ({
  on: r.on,
  channel: r.channel,
  title: cleanCallout(r.title),
  language: r.language,
});
const same = (a: Values, b: Values) => JSON.stringify(valuesOf(a)) === JSON.stringify(valuesOf(b));

function refusal(status: number | undefined, t: WorkspaceDictionary) {
  if (status === 401) return SIGNED_OUT;
  if (status === 429) return t["posts.rateLimited"];
  if (status === 400) return t["posts.titleTooLong"];
  return t["posts.failed"];
}

/** The card's values, which differ from what the server has, and Save. */
function usePosts(slug: string, rows: PostView[], t: WorkspaceDictionary) {
  const router = useRouter();
  const start = () => Object.fromEntries(rows.map((r) => [r.post, valuesOf(r)]));
  const [values, setValues] = useState<Record<string, Values>>(start);
  const [kept, setKept] = useState<Record<string, Values>>(start);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [failure, setFailure] = useState<{ post: CatalogPost; status: number | undefined } | null>(
    null,
  );
  const changed = rows
    .map((r) => r.post)
    .filter((p) => !same(values[p] as Values, kept[p] as Values));
  const change = (post: CatalogPost, next: Partial<Values>) => {
    setSaved(false);
    setValues((v) => ({ ...v, [post]: { ...(v[post] as Values), ...next } }));
  };
  const save = async () => {
    setBusy(true);
    setFailure(null);
    for (const post of changed) {
      const v = values[post] as Values;
      const res = await fetch(`/api/w/${slug}/posts`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ post, ...v }),
      }).catch(() => null);
      if (!res?.ok) {
        setBusy(false);
        setFailure({ post, status: res?.status });
        // The fold opens from code only here, so the officer sees what failed (#975).
        const fold = document.getElementById(`post-${post}-fold`) as HTMLDetailsElement | null;
        if (fold) fold.open = true;
        const title = res?.status === 400 ? document.getElementById(`post-${post}-title`) : null;
        return (title ?? fold?.querySelector("summary"))?.focus();
      }
      const body = (await res.json()) as { title: string };
      const stored = { ...v, title: body.title };
      setKept((k) => ({ ...k, [post]: stored }));
      setValues((x) => ({ ...x, [post]: stored }));
    }
    setBusy(false);
    setSaved(true);
    // The page's "On this page" row counts the posts on.
    router.refresh();
  };
  const error =
    failure &&
    (failure.status === 401
      ? SIGNED_OUT
      : fill(t["save.failedPost"], {
          post: t[`posts.${failure.post}.name`],
          reason: refusal(failure.status, t),
        }));
  return { values, kept, change, changes: changed.length, busy, saved, failure, error, save };
}

/** "Members’ channel (#members)", or "(not set up)" when it has no webhook. */
function channelLabel(c: { channel: PostChannel; name: string | null }, t: WorkspaceDictionary) {
  const name = t[`posts.channel.${c.channel}`];
  return c.name ? `${name} (#${c.name})` : fill(t["posts.channel.notSet"], { channel: name });
}

/** The post's state in words: off, on with when and where, or on with nothing posted (`warn`). */
function postState(row: PostView, v: Values, t: WorkspaceDictionary) {
  if (!v.on) return { text: t["posts.off"], warn: false };
  const target = row.channels.find((c) => c.channel === v.channel);
  if (!target?.name) {
    const channel = t[`posts.channel.${v.channel}`].toLowerCase();
    return { text: fill(t["posts.rowNoChannel"], { channel }), warn: true };
  }
  const when = { day: row.day ?? "", from: row.from, to: row.to, channel: target.name };
  // The KvK recap goes only on a KvK's day: "After each KvK (Saturday), …", never "Every Saturday". The
  // KvK reminder goes before the KvK's start, when that start is in the event's window.
  const entry = POST_CATALOG[row.post];
  const key = entry.marks
    ? "posts.whenKvkSoon"
    : entry.weekday === "event"
      ? "posts.whenKvk"
      : row.day === null
        ? "posts.whenDaily"
        : "posts.when";
  return { text: fill(t["posts.rowOn"], { next: fill(t[key], when) }), warn: false };
}

const State = (props: { text: string; warn: boolean }) => (
  <span className={`block ${props.warn ? "font-semibold text-yarn" : ""}`}>{props.text}</span>
);

/**
 * A post's summary (#975): its name and state, so the closed fold is enough to see what goes out. A change
 * is never shown as saved: "Saved: …", then "After you save: …" when the state changes.
 */
function PostSummary(props: {
  row: PostView;
  v: Values;
  kept: Values;
  failed: string | null;
  t: WorkspaceDictionary;
}) {
  const { row, v, t } = props;
  const now = postState(row, v, t);
  const before = postState(row, props.kept, t);
  const changed = !same(v, props.kept);
  const over = calloutLength(cleanCallout(v.title)) > POST_TITLE_LIMIT;
  return (
    <>
      <span id={`post-${row.post}-name`} className="block">
        {t[`posts.${row.post}.name`]}
      </span>
      <span className="block text-body-sm font-normal text-ink">
        {changed ? (
          <>
            <State text={fill(t["save.savedState"], { state: before.text })} warn={before.warn} />
            {now.text !== before.text && (
              <State text={fill(t["save.afterSave"], { state: now.text })} warn={now.warn} />
            )}
          </>
        ) : (
          <State {...now} />
        )}
        {over && (
          <span className="block font-semibold text-seal">{t["posts.rowTitleTooLong"]}</span>
        )}
        <FoldNotes changed={changed} failed={props.failed} t={t} />
      </span>
    </>
  );
}

/** The officers' title: empty for ours, counted as the server counts it (cleaned, in graphemes). */
function TitleField(props: {
  post: CatalogPost;
  title: string;
  /** Our title in the language the post is written in. */
  defaultTitle: string;
  onChange: (title: string) => void;
  t: WorkspaceDictionary;
}) {
  const { post, t } = props;
  const id = `post-${post}-title`;
  const length = calloutLength(cleanCallout(props.title));
  const over = length > POST_TITLE_LIMIT;
  return (
    <>
      <label htmlFor={id} className="mt-3 block font-medium">
        {t["posts.title"]}
      </label>
      <p id={`${id}-help`} className="text-body-sm text-ink/75">
        {fill(t["posts.titleHelp"], { title: props.defaultTitle })}
      </p>
      <input
        id={id}
        type="text"
        value={props.title}
        onChange={(e) => props.onChange(e.target.value)}
        aria-invalid={over || undefined}
        aria-describedby={`${id}-help ${id}-count`}
        autoComplete="off"
        className={`${FIELD} mt-2 text-[16px]`}
      />
      <p
        id={`${id}-count`}
        className={`mt-1 text-body-sm tabular-nums ${over ? "font-semibold text-seal" : "text-ink/75"}`}
      >
        {over ? t["posts.titleTooLong"] : fill(t["posts.titleCount"], { n: length })}
      </p>
    </>
  );
}

function PostFields(props: {
  row: PostView;
  v: Values;
  kept: Values;
  failed: string | null;
  onChange: (next: Partial<Values>) => void;
  t: WorkspaceDictionary;
}) {
  const { row, v, t } = props;
  const id = `post-${row.post}`;
  const select = `${FIELD} max-w-sm text-[16px]`;
  return (
    <Fold
      id={`${id}-fold`}
      labelledBy={`${id}-name`}
      className="py-1"
      wide
      summary={<PostSummary row={row} v={v} kept={props.kept} failed={props.failed} t={t} />}
    >
      <div className="pb-3">
        <p className="text-body-sm text-ink/75">{t[`posts.${row.post}.what`]}</p>
        <div className="mt-2">
          <CheckField
            label={t["posts.turnOn"]}
            checked={v.on}
            onChange={(e) => props.onChange({ on: e.target.checked })}
          />
        </div>
        <label className="mt-3 grid justify-items-start gap-2">
          <span className="font-medium">{t["posts.channel"]}</span>
          <select
            value={v.channel}
            onChange={(e) => props.onChange({ channel: e.target.value as PostChannel })}
            className={select}
          >
            {row.channels.map((c) => (
              <option key={c.channel} value={c.channel}>
                {channelLabel(c, t)}
              </option>
            ))}
          </select>
        </label>
        <p className="mt-3">
          <span className="block font-medium">{t["posts.day"]}</span>
          {fill(t[`posts.${row.post}.day`], { day: row.day ?? "" })}
        </p>
        <TitleField
          post={row.post}
          title={v.title}
          defaultTitle={row.defaultTitles[v.language]}
          onChange={(title) => props.onChange({ title })}
          t={t}
        />
        <label className="mt-3 grid justify-items-start gap-2">
          <span className="font-medium">{t["posts.language"]}</span>
          <select
            value={v.language}
            onChange={(e) => props.onChange({ language: e.target.value as WorkspaceLanguage })}
            className={`${FIELD} max-w-56 text-[16px]`}
          >
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.name}
              </option>
            ))}
          </select>
        </label>
      </div>
    </Fold>
  );
}

export function PostCatalog(props: {
  slug: string;
  rows: PostView[];
  t: WorkspaceDictionary;
  language: string;
}) {
  const { t } = props;
  const { values, kept, change, changes, busy, saved, failure, error, save } = usePosts(
    props.slug,
    props.rows,
    t,
  );
  return (
    <section aria-labelledby="posts" className="drawn-card mt-6 max-w-2xl px-4 py-3">
      <h2 id="posts" className="font-subhead text-display-sm">
        {t["posts.head"]}
      </h2>
      <p className="mt-1">{t["posts.lead"]}</p>
      {props.rows.map((row) => (
        <PostFields
          key={row.post}
          row={row}
          v={values[row.post] as Values}
          kept={kept[row.post] as Values}
          failed={
            failure?.post === row.post ? rowRefusal(failure.status, t, t["posts.rowTooLong"]) : null
          }
          onChange={(next) => change(row.post, next)}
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
