// The event's alliance page's links beside its title: the alliance's own page (issue 898), the member history (D60), the merge simulator, which
// opens with this alliance as A (D84) while its flag is on (D91), and the member flow (D89).
import { TextLink } from "@/lib/brand/components/TextLink";
import type { Dictionary } from "@/lib/copy";
import { isOn } from "@/lib/flags";

import { AlliancePageLink } from "./AllianceEventLinks";
import { FLOW_PATH } from "./FlowPicker";
import { mergeHref } from "./MergePicker";

const LINK = "inline-flex min-h-11 items-center px-2 text-sm font-medium";

export async function AllianceLinks({ unionId, copy }: { unionId: number; copy: Dictionary }) {
  const merge = await isOn("merge-simulator");
  return (
    <>
      <AlliancePageLink unionId={unionId} copy={copy} />
      <TextLink href={`/alliances/${unionId}/history`} className={LINK}>
        {copy.history.title} <span aria-hidden="true">&nbsp;→</span>
      </TextLink>
      {merge && (
        <TextLink href={mergeHref(unionId, null)} className={LINK}>
          {copy.merge.link} <span aria-hidden="true">&nbsp;→</span>
        </TextLink>
      )}
      <TextLink href={FLOW_PATH} className={LINK}>
        {copy.flow.title} <span aria-hidden="true">&nbsp;→</span>
      </TextLink>
    </>
  );
}
