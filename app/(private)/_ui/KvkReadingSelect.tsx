"use client";

// The KvK map's two selects: the KvK, and its reading (Start, each sample, End). Each option is a server-built
// address on the Insights page (`?mapEvent=&reading=`), so a choice is a navigation that keeps the scroll position;
// the ‹ › links beside it work without JavaScript.
import { useRouter } from "next/navigation";

export function KvkReadingSelect(props: {
  label: string;
  options: { href: string; label: string }[];
  chosen: number;
}) {
  const router = useRouter();
  return (
    <label className="flex min-w-0 flex-1 items-center gap-2 text-body-sm">
      <span className="shrink-0">{props.label}</span>
      <select
        value={props.chosen}
        onChange={(e) => {
          const to = props.options[Number(e.target.value)];
          if (to) router.push(to.href, { scroll: false });
        }}
        className="drawn-field min-h-11 w-full min-w-0 px-2 tabular-nums"
      >
        {props.chosen < 0 && (
          <option value={-1} disabled>
            —
          </option>
        )}
        {props.options.map((o, i) => (
          <option key={i} value={i}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
