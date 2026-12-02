// The desk's workspace row for this request (issues 462, 438, 892): its branding (tab title, icon, accent;
// D167) and its default desk language. Both are public on purpose (a title, a choice, a colour id and a
// language, no roster field), so no session is needed. The metadata, the layout, the frame and the page each
// ask for them; the row and its alliance's label are read once per request and slug. React `cache` keeps that
// read for one server request only and keys it by the slug (D141, amendment 2026-12-02): one workspace's row
// never serves another, and the next request reads again, so a saved branding or language shows on the next
// view. The issue-471 guard allows React `cache` in this file alone (lib/private/roster-fields.test.ts).
import { cache } from "react";

import { withPageDb } from "@/lib/page";
import { brandingOf, brandingRead } from "@/lib/private/branding";
import { deskLanguageOf } from "@/lib/private/desk-language";
import { SLUG } from "@/lib/private/sign-in";

const deskRow = cache(async (slug: string) =>
  SLUG.test(slug) ? withPageDb((db) => brandingRead(db, slug)) : null,
);

/** The desk's branding, defaults filled in; `fallback` is the title for an alliance with no tag. Null for a bad slug. */
export const deskBranding = async (slug: string, fallback: string) => {
  const read = await deskRow(slug);
  return read && brandingOf(read, fallback);
};

/** The workspace's default desk language; null for none or a bad slug. */
export const deskDefaultLanguage = async (slug: string) =>
  deskLanguageOf((await deskRow(slug))?.row.defaultLanguage ?? null);
