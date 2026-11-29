// `/`: the home event's comparison, the same page as `/events/[id]` (`app/_ui/event-route.tsx`).
import type { Metadata } from "next";

import { EventRoute, eventRouteMetadata } from "@/app/_ui/event-route";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export const generateMetadata = ({ searchParams }: Props): Promise<Metadata> =>
  eventRouteMetadata(null, searchParams);

export default function HomePage({ searchParams }: Props) {
  return <EventRoute id={null} path="/" searchParams={searchParams} />;
}
