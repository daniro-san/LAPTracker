// A path under /w/[slug] no page answers (issue 908): a not-found file only runs for a `notFound()` call, so
// this catch-all raises one and the desk's own not-found page (../not-found.tsx) renders.
import { notFound } from "next/navigation";

export default function UnknownDeskPath(): never {
  notFound();
}
