"use client";

// Filters that change the same page (issue 939): the address changes and the server renders the new figures
// in place, without loading a new document, so the scroll position, the focus and the rest of the page's
// state stay. Without JavaScript the form is a plain GET and the link a plain link. `next/form` is not used:
// it shows no pending state for a GET form, and its fields keep their old values after Back.
import Link, { useLinkStatus } from "next/link";
import { useRouter } from "next/navigation";
import { type MouseEvent, type ReactNode, useEffect, useRef, useState, useTransition } from "react";

import { OfflineNotice } from "./OfflineNotice";
import { fieldsToSet } from "./query-fields";

/** A fixed-size dot that shows while the new figures load, so nothing moves. */
const DOT = "ml-1.5 inline-block size-2 shrink-0 rounded-full bg-current motion-safe:animate-pulse";

function LinkDot() {
  const { pending } = useLinkStatus();
  return <span aria-hidden="true" className={`${DOT} ${pending ? "" : "invisible"}`} />;
}

/** A change of the same page. Offline it does nothing and asks to try again (`notice`). */
function useChange() {
  const [failed, setFailed] = useState<(() => void) | null>(null);
  const change = (go: () => void) => {
    const run = () => {
      if (!navigator.onLine) return;
      setFailed(null);
      go();
    };
    if (navigator.onLine) run();
    else setFailed(() => run);
  };
  return { change, notice: failed && <OfflineNotice retry={failed} /> };
}

/** A link to the same page with another choice. Never prefetched: each address is a server read. */
export function InPlaceLink({
  href,
  className,
  current = false,
  disabled = false,
  label,
  children,
  ...data
}: {
  href: string;
  className: string;
  /** This choice is the one shown. */
  current?: boolean;
  /** There is nothing to go to (the last page's Next): it stays a link, so it keeps the focus. */
  disabled?: boolean;
  label?: string;
  children: ReactNode;
  /** A public view control's name, for the tap count (issue 1064). */
  "data-view-control"?: string;
}) {
  const router = useRouter();
  const { change, notice } = useChange();
  const onClick = (event: MouseEvent) => {
    if (disabled) event.preventDefault();
    else if (!navigator.onLine) {
      event.preventDefault();
      change(() => router.push(href, { scroll: false }));
    }
  };
  return (
    <>
      <Link
        href={href}
        scroll={false}
        prefetch={false}
        aria-label={label}
        aria-current={current ? "true" : undefined}
        aria-disabled={disabled || undefined}
        onClick={onClick}
        className={className}
        {...data}
      >
        {children}
        <LinkDot />
      </Link>
      {notice}
    </>
  );
}

/** The form's fields by name, as it sends them (no field is there twice). */
const textFields = (form: HTMLFormElement) =>
  Object.fromEntries(
    [...new FormData(form)].flatMap(([name, value]) =>
      typeof value === "string" ? [[name, value] as const] : [],
    ),
  );

/**
 * A GET form whose answer is the same page. `values` are the fields' values from the address. The fields
 * keep what the reader picks; they take `values` when the address changes (Back, a quick range, a swap) and
 * when a submit's answer is here, so a choice the server did not take does not stay. A field changed since that
 * submit keeps its newer choice (`fieldsToSet`), whichever answer comes last. New figures for the same
 * address, such as a page that updates itself (issue 931), leave them alone.
 */
export function QueryForm({
  action,
  values,
  role,
  className,
  children,
}: {
  /** The page's path, with the anchor that the address keeps. */
  action: string;
  values: Record<string, string>;
  role?: "search";
  className: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const { change, notice } = useChange();
  const form = useRef<HTMLFormElement>(null);
  const [pending, startTransition] = useTransition();
  const wanted = JSON.stringify(values);
  const shown = useRef({ wanted, pending });
  // By the address a submit asked for: what it sent. Cleared once no answer is on its way, and on Back.
  const sent = useRef(new Map<string, Record<string, string>>());
  useEffect(() => {
    const submits = sent.current;
    const forget = () => submits.clear();
    window.addEventListener("popstate", forget);
    return () => window.removeEventListener("popstate", forget);
  }, []);
  useEffect(() => {
    const last = shown.current;
    shown.current = { wanted, pending };
    if (last.wanted === wanted && !(last.pending && !pending)) return;
    const own = sent.current.get(window.location.pathname + window.location.search);
    if (!pending) sent.current.clear();
    if (!form.current) return;
    const set = fieldsToSet(
      textFields(form.current),
      JSON.parse(wanted) as Record<string, string>,
      own,
    );
    for (const [name, value] of Object.entries(set)) {
      const field = form.current.elements.namedItem(name);
      if (field instanceof HTMLSelectElement || field instanceof HTMLInputElement)
        field.value = value;
    }
  }, [wanted, pending]);
  return (
    <form
      ref={form}
      method="get"
      action={action}
      role={role}
      aria-busy={pending}
      data-pending={pending || undefined}
      className={`group/query ${className}`}
      onSubmit={(event) => {
        event.preventDefault();
        const [path, anchor] = action.split("#");
        const fields = textFields(event.currentTarget);
        const query = new URLSearchParams(fields);
        const href = `${path}?${query}${anchor ? `#${anchor}` : ""}`;
        const { pathname, search, hash } = window.location;
        // The same address again adds no step to Back, as in a browser's own form.
        const go = href === `${pathname}${search}${hash}` ? router.replace : router.push;
        change(() => {
          sent.current.set(`${path}?${query}`, fields);
          startTransition(() => go(href, { scroll: false }));
        });
      }}
    >
      {children}
      {notice}
    </form>
  );
}

/** Inside a `QueryForm`'s submit button. */
export const SubmitDot = () => (
  <span aria-hidden="true" className={`${DOT} invisible group-data-[pending]/query:visible`} />
);
