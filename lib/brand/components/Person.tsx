// The account symbol (the workspace header's account button, issue 907): head and shoulders in the 20 px
// line style of the gear, the sun and the moon, drawn in currentColor.
export function Person() {
  return (
    <svg
      viewBox="0 0 20 20"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <circle cx="10" cy="6.25" r="3.5" />
      <path d="M3 17.5c.4-4 3-6 7-6s6.6 2 7 6" />
    </svg>
  );
}
