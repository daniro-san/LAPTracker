// GET /img/card/alliance/[unionId]: the alliance page's link preview card (issue 830, D164, #1010): its name
// and its head's Might, Members and Server rank, from the page's shared read.
import { alliancePageLabel } from "@/app/_ui/AllianceDossier";
import { alliancePageCard, CARD_LOCALE } from "@/app/_ui/link-card-facts";
import { sharedAlliancePage } from "@/app/_ui/public-reads";
import { copy } from "@/lib/copy";
import { notFoundImage } from "@/lib/images";
import { canonicalRedirect, linkCardResponse } from "@/lib/link-card";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ unionId: string }> },
): Promise<Response> {
  const canonical = canonicalRedirect(request);
  if (canonical) return canonical;
  const { unionId } = await params;
  if (!/^\d{1,15}$/.test(unionId)) return notFoundImage();
  // The page's entry without today's lookup: the picture has no database read of its own (D164).
  const read = await sharedAlliancePage(Number(unionId), null);
  if (!read) return notFoundImage();
  const label = alliancePageLabel(read.page, read.board, Number(unionId));
  return linkCardResponse(alliancePageCard(label, read.page, read.board, copy, CARD_LOCALE));
}
