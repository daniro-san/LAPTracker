// GET /img/card/alliance/[unionId][?l=<ms>]: the alliance page's link preview card (issue 830, D164, #1010):
// its name and its head's Might, Members and Server rank, from the page's shared read under the page's own
// key, today's lookup time. The page's og:image names that time as `l`; any other URL (a made-up or old `l`,
// another query) gets a 308 to that one before anything is drawn, so a made-up URL forces no render and adds
// no shared entry.
import { alliancePageLabel } from "@/app/_ui/AllianceDossier";
import { alliancePageCard, CARD_LOCALE } from "@/app/_ui/link-card-facts";
import { sharedAlliancePage } from "@/app/_ui/public-reads";
import { copy } from "@/lib/copy";
import { DataUnavailableError } from "@/lib/data-unavailable";
import { getEnv } from "@/lib/env";
import { notFoundImage } from "@/lib/images";
import { linkCardResponse } from "@/lib/link-card";
import { withPageDb } from "@/lib/page";
import { todaysLookupAt } from "@/lib/queries/alliance-list";

/** Today's lookup time, null with none or with the database down (as the page, D143). */
const lookupNow = (unionId: number) =>
  withPageDb((db) => todaysLookupAt(db, unionId, new Date(), getEnv())).catch((error: unknown) => {
    if (error instanceof DataUnavailableError) return null;
    throw error;
  });

export async function GET(
  request: Request,
  { params }: { params: Promise<{ unionId: string }> },
): Promise<Response> {
  const { unionId } = await params;
  if (!/^\d{1,15}$/.test(unionId)) return notFoundImage();
  const id = Number(unionId);
  const lookup = await lookupNow(id);
  const url = new URL(request.url);
  const wanted = `${url.origin}${url.pathname}${lookup === null ? "" : `?l=${lookup}`}`;
  if (request.url !== wanted) return Response.redirect(wanted, 308);
  const read = await sharedAlliancePage(id, lookup);
  if (!read) return notFoundImage();
  const label = alliancePageLabel(read.page, read.board, id);
  return linkCardResponse(alliancePageCard(label, read.page, read.board, copy, CARD_LOCALE));
}
