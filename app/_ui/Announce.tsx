"use client";

// Says a filter's new result to a screen reader, once (issue 939, UX review): its short text, never the list.
// Only when the choice (`of`) changed. A page that updates itself (issue 931) changes the text and says nothing.
import { useState } from "react";

export function Announce({ of, text }: { of: string; text: string }) {
  const [said, setSaid] = useState({ of, text: "" });
  if (said.of !== of) setSaid({ of, text });
  return (
    <p role="status" className="sr-only">
      {said.text}
    </p>
  );
}
