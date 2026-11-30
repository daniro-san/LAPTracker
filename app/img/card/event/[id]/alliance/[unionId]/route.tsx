// GET /img/card/event/[id]/alliance/[unionId]: an alliance-in-an-event page's link preview card (issue 830,
// D164): its totals with their change and its rank, from the event page's shared read (`eventAllianceCard`,
// which the page's og:description uses too).
import { eventAllianceCard } from "@/app/_ui/event-page";
import { CARD_LOCALE } from "@/app/_ui/link-card-facts";
import { copy } from "@/lib/copy";
import { notFoundImage } from "@/lib/images";
import { canonicalRedirect, linkCardResponse } from "@/lib/link-card";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string; unionId: string }> },
): Promise<Response> {
  const canonical = canonicalRedirect(request);
  if (canonical) return canonical;
  const { id, unionId } = await params;
  if (!/^\d{1,9}$/.test(id) || !/^\d{1,15}$/.test(unionId)) return notFoundImage();
  const read = await eventAllianceCard(Number(id), Number(unionId), copy, CARD_LOCALE);
  return read ? linkCardResponse(read.card) : notFoundImage();
}
