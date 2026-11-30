// Insights → KvK's map in use (issue 1064): `ws_kvk_map_used` once per action per page view. A new path
// starts a new view; another KvK or reading on the same Insights page does not. Never who, which or where.
import { track, type KvkMapAction } from "@/lib/analytics/events";

let counted = { path: "", actions: new Set<KvkMapAction>() };

export function mapUsed(action: KvkMapAction, path = location.pathname): void {
  if (counted.path !== path) counted = { path, actions: new Set() };
  if (counted.actions.has(action)) return;
  counted.actions.add(action);
  track("ws_kvk_map_used", { action });
}
