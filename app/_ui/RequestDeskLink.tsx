// The alliance page's "Request an Officers' Desk" link (issue 1244), while its flag is on (D91): one quiet
// line under the head that opens the existing request form (D130) with this alliance already picked. Shown
// for every alliance: the page reads nothing of requests or Desks, and the form answers on send.
import { TextLink } from "@/lib/brand/components/TextLink";
import type { Dictionary } from "@/lib/copy";
import { isOn } from "@/lib/flags";

export async function RequestDeskLink({ unionId, copy }: { unionId: number; copy: Dictionary }) {
  if (!(await isOn("request-desk-link"))) return null;
  return (
    <p className="mt-1">
      <TextLink
        href={`/w/request?alliance=${unionId}`}
        prefetch={false}
        className="inline-flex min-h-11 items-center text-body-sm font-medium"
      >
        {/* One flex item, so a wrapped line keeps the arrow at the end of its text. */}
        <span>
          {copy.alliancePage.requestDesk}
          <span aria-hidden="true">&nbsp;→</span>
        </span>
      </TextLink>
    </p>
  );
}
