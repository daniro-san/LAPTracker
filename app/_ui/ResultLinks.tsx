// The way to an event's results from the top of its pages (issue 939, D171): they sit under the ledger or an
// alliance's cards, several phone screens down. One link per section, by the section's subject, under one
// title. A link within this page ends in ↓, one to another page in ›. Only sections the page has.
import Link from "next/link";

import { JumpLink } from "./JumpLink";

export interface ResultLink {
  /** `#id` on this page; this page with another filter (`here`); or another page's address. */
  href: string;
  label: string;
  /** The address is this page's, so the arrow points down. */
  here?: boolean;
}

// Two lines for a long label (another language, larger text), every cell of a row the same height.
const CHIP =
  "drawn-frame-soft tint-button flex h-full min-h-11 items-center justify-between gap-2 px-3 py-1 text-sm font-medium text-plum";

export function ResultLinks({ title, links }: { title: string; links: readonly ResultLink[] }) {
  if (links.length === 0) return null;
  return (
    <nav aria-label={title} className="my-3">
      <p className="mb-1 text-sm font-semibold" aria-hidden="true">
        {title}
      </p>
      <ul className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        {links.map(({ href, label, here }) => (
          <li key={href}>
            {href.startsWith("#") ? (
              <JumpLink id={href.slice(1)} className={CHIP}>
                <span className="min-w-0">{label}</span>
                <span aria-hidden="true">↓</span>
              </JumpLink>
            ) : (
              <Link href={href} prefetch={false} className={CHIP}>
                <span className="min-w-0">{label}</span>
                <span aria-hidden="true">{here ? "↓" : "›"}</span>
              </Link>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}
