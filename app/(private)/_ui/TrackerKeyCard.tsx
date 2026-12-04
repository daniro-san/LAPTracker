// Alliance settings → Tracker key (D124): why the key matters, the key itself (TrackerKeyForm), what reads by
// itself on a key that reads (issue 1233), today's squads read (D132) and the key's headroom (issue 869).
import type { ComponentProps } from "react";

import { getEnv } from "@/lib/env";
import type { AllianceFeaturesView } from "@/lib/private/alliance-features";
import type { WorkspaceDictionary, WorkspaceLanguage } from "@/lib/private/dictionary";
import type { Headroom } from "@/lib/private/key-headroom";
import { fill } from "@/lib/words";

import { keyFeatures, keyRuns } from "./key-features";
import { KeyHeadroom } from "./KeyHeadroom";
import { TrackerKeyForm } from "./TrackerKeyForm";

/**
 * Why the key matters (issue 1233): daily data needs none, and what it adds. Here and on Home's key card;
 * `optional` starts with "Optional.", which Home's heading already says.
 */
export function KeyLead(props: { t: WorkspaceDictionary; language: string; optional?: boolean }) {
  const { t, language } = props;
  const lead = props.optional ? `${t["key.optional"]} ${t["key.lead"]}` : t["key.lead"];
  return (
    <>
      <p className="mt-1">{lead}</p>
      <p className="mt-1">{fill(t["key.leadMore"], { features: keyFeatures(t, language) })}</p>
    </>
  );
}

/** The first card: why the key matters, the key, what reads by itself on it, and today's squads read. */
export function TrackerKeyCard(props: {
  slug: string;
  view: ComponentProps<typeof TrackerKeyForm>["view"];
  /** The Features card's view: what reads by itself on a key that reads (issue 1233). */
  features: AllianceFeaturesView;
  squads: string | null;
  headroom: Headroom | null;
  siteKey: boolean;
  language: WorkspaceLanguage;
  t: WorkspaceDictionary;
}) {
  const { t } = props;
  const reads = props.view.state === "ok" || props.view.state === "site";
  const runs = reads && keyRuns(props.features, t, props.language);
  return (
    <section aria-labelledby="tracker-key" className="drawn-card max-w-2xl px-4 py-3">
      <h2 id="tracker-key" className="font-subhead text-display-sm">
        {t["key.head"]}
      </h2>
      <KeyLead t={t} language={props.language} optional />
      <TrackerKeyForm
        slug={props.slug}
        keyPage={new URL("/account", getEnv().LAP_API_BASE_URL).href}
        view={props.view}
        t={t}
      />
      {runs && (
        <>
          <p className="mt-3">{runs}</p>
          <a href="#features" className="text-link inline-flex min-h-11 items-center font-semibold">
            {t["switches.head"]} ›
          </a>
        </>
      )}
      {props.squads && <p className="mt-3 text-body-sm tabular-nums">{props.squads}</p>}
      {props.headroom && (
        <KeyHeadroom
          headroom={props.headroom}
          siteKey={props.siteKey}
          t={t}
          language={props.language}
        />
      )}
    </section>
  );
}
