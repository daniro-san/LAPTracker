// The "So far" line's markup (issue 931). On its own, without SoFar.tsx's figures, so the client-side range
// picker (RangeForm) can draw it.
export function SoFarLine({
  text,
  notes = [],
}: {
  text: string;
  notes?: readonly (string | null)[];
}) {
  return (
    <div className="my-2 border-l-2 border-plum pl-3 text-sm tabular-nums">
      <p className="font-medium">{text}</p>
      {notes.map((n) => n && <p key={n}>{n}</p>)}
    </div>
  );
}
