// The cities' crosshatch and the blocked spots' hatch (D176, issue 1029): one definition for the planner's
// pieces, the war room's city layer (D187) and the legend's city swatch.
const HATCH = (u: number) => `M0 0L${3 * u} ${3 * u}M${3 * u} 0L0 ${3 * u}`;

/** The cities' crosshatch and the blocked spots' hatch, `u` tiles to a pixel so they keep their pixel size. */
export function Hatches({ id, u }: { id: string; u: number }) {
  return (
    <defs>
      <pattern id={`${id}-city`} width={3 * u} height={3 * u} patternUnits="userSpaceOnUse">
        <path
          d={HATCH(u)}
          className="stroke-(--map-line)"
          strokeOpacity={0.7}
          strokeWidth={0.6 * u}
        />
      </pattern>
      <pattern
        id={`${id}-bad`}
        width={4 * u}
        height={4 * u}
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(45)"
      >
        <path d={`M0 ${2 * u}H${4 * u}`} className="stroke-seal" strokeWidth={1.2 * u} />
      </pattern>
    </defs>
  );
}
