// "Send feedback" (D157) at the end of a desk or board page: the button with only its own words, so the page
// sends the client none of the rest of the dictionary.
import type { WorkspaceDictionary, WorkspaceLanguage } from "@/lib/private/dictionary";
import { feedbackWords } from "@/lib/private/dictionary.feedback";

import { FeedbackButton } from "./FeedbackButton";
import { sheetWords } from "./sheet-words";

/** How much the end-of-page block (FeedbackButton) adds under a page, with the page's 20 px bottom padding, rounded up: its
 * 40 px top margin, rule, 16 px padding and 44 px button (issue 1150). In rem, so it grows with the text. */
export const FEEDBACK_FOOT = "8rem";

export function Feedback(props: {
  slug: string;
  area: "desk" | "board";
  language: WorkspaceLanguage;
  t: WorkspaceDictionary;
}) {
  return (
    <FeedbackButton
      slug={props.slug}
      area={props.area}
      language={props.language}
      words={feedbackWords(props.t)}
      sheet={sheetWords(props.t)}
    />
  );
}
