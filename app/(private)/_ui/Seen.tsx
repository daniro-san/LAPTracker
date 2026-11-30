"use client";

// A desk card's view counted once (issue 1064): the event goes when the element with id `target` (the card's
// heading) first comes on screen, once per mount, so a server-rendered card stays as it is. Renders nothing.
// Only the events listed here, each with its closed-list properties.
import { useEffect } from "react";

import { track, type AnalyticsEvents } from "@/lib/analytics/events";

type SeenEvent = "ws_opponent_card_viewed" | "ws_debrief_viewed" | "ws_kvk_map_used";

export function Seen<E extends SeenEvent>(props: {
  target: string;
  event: E;
  properties: AnalyticsEvents[E];
}) {
  const { target, event, properties } = props;
  // One closed-list value at most: a string key keeps the effect from running again on every render.
  const key = JSON.stringify(properties);
  useEffect(() => {
    const el = document.getElementById(target);
    if (!el || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      observer.disconnect();
      (track as (e: SeenEvent, p: object) => void)(event, JSON.parse(key) as object);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [target, event, key]);
  return null;
}
