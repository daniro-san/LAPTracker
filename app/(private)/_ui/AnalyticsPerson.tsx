"use client";

// Names the desk's or the board's visitor to PostHog by a pseudonymous id (D115): the page renders this only
// when analytics is on, with the id made on the server (lib/analytics/person.ts). The workspace's slug and
// its alliance's tag go on every later event of the page load (issue 452), with the desk language (issue
// 1064). Renders nothing.
import { useEffect } from "react";

import { identify, registerWorkspace } from "@/lib/analytics/events";
import type { AnalyticsPersonProps } from "@/lib/analytics/person";

export function AnalyticsPerson({ id, tier, workspace, alliance, language }: AnalyticsPersonProps) {
  useEffect(() => {
    registerWorkspace(workspace, alliance, language);
    identify(id, tier, workspace, language);
  }, [id, tier, workspace, alliance, language]);
  return null;
}
