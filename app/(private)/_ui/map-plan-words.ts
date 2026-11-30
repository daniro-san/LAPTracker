// The map plans' words (issue 1029, D176) out of the officer's dictionary, for the client components.
import type { WorkspaceDictionary } from "@/lib/private/dictionary";
import { mapPlanEn, type MapPlanKey, type MapPlanWords } from "@/lib/private/dictionary.map-plan";

export const planWordsOf = (t: WorkspaceDictionary): MapPlanWords =>
  Object.fromEntries(Object.keys(mapPlanEn).map((k) => [k, t[k as MapPlanKey]])) as MapPlanWords;
