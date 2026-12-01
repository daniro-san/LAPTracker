"use client";

// The map planner's write call (issue 1029, D176): POST to the map plans route, answered as "ok" with the
// route's body (a new plan's `choose` when the rule picks no server, issue 1099), or the route's error code
// ("failed" for anything unexpected).
export async function postPlan(
  slug: string,
  body: object,
): Promise<
  | { code: "ok"; id?: number; rev?: number; choose?: { server: number; members: number }[] }
  | { code: string }
> {
  try {
    const res = await fetch(`/api/w/${slug}/map-plans`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = (await res.json()) as {
      code?: string;
      id?: number;
      rev?: number;
      choose?: { server: number; members: number }[];
    };
    return res.ok ? { ...json, code: "ok" } : { code: json.code ?? "failed" };
  } catch {
    return { code: "failed" };
  }
}
