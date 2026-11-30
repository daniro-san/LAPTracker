// `/events/[id]`: any past event, the same page as `/` (`app/_ui/event-route.tsx`).
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { EventRoute, eventRouteMetadata } from "@/app/_ui/event-route";
import { notFoundTitle } from "@/app/_ui/locale";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const idOf = (raw: string) => (/^\d{1,9}$/.test(raw) ? Number(raw) : null);

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const id = idOf((await params).id);
  return id === null ? notFoundTitle() : eventRouteMetadata(id, searchParams);
}

export default async function EventPage({ params, searchParams }: Props) {
  const id = idOf((await params).id);
  if (id === null) notFound();
  return <EventRoute id={id} path={`/events/${id}`} searchParams={searchParams} />;
}
