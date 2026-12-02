// A map toggle (issue 913), in its own file so the map's controls and the Now view share one.
import type { ButtonHTMLAttributes, ReactNode } from "react";

/** A map toggle (issue 913): pressed or not for a screen reader, and a ✓ before its word when on, so the
 * state is never only the fill's colour. The layers, the filters and the Now view's trail range use it. */
export function Toggle({
  on,
  children,
  ...rest
}: { on: boolean; children: ReactNode } & Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "children" | "aria-pressed" | "type"
>) {
  return (
    <button type="button" aria-pressed={on} {...rest}>
      {on && <span aria-hidden="true">✓</span>}
      {children}
    </button>
  );
}
