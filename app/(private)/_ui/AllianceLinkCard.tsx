"use client";

// Alliance settings → Alliance link (D177, issue 1054): a read-only page of the board's week and notices for
// members without Discord. The card says whether a link works and when it was last made or turned off, and
// has "Make a new link" and "Turn off". Only the link's fingerprint is kept, so a new link is shown here once,
// with Copy; a new link or Turn off stops the old one at once, which a question says first.
import { useRouter } from "next/navigation";
import { useState } from "react";

import { buttonClass } from "@/lib/brand/components/Button";
import type { WorkspaceDictionary } from "@/lib/private/dictionary";

import { AskSheet } from "./AskSheet";
import { CopyButton } from "./CopyButton";
import { RefusalLine, SIGNED_OUT } from "./SignedOut";

type Action = "make" | "off";

/** The link just made, shown once, with Copy. */
function NewLink({ link, t }: { link: string; t: WorkspaceDictionary }) {
  return (
    <div className="mt-3">
      <p className="font-semibold">{t["alink.new"]}</p>
      <p
        translate="no"
        className="mt-1 border border-rule px-3 py-2 font-mono text-body-sm break-all"
      >
        {link}
      </p>
      <p className="mt-1 text-body-sm">{t["alink.once"]}</p>
      <CopyButton
        text={link}
        labels={{ copy: t["alink.copy"], copied: t["howto.copied"], failed: t["howto.copyFailed"] }}
        className="mt-2"
      />
    </div>
  );
}

export function AllianceLinkCard(props: {
  slug: string;
  /** A link works now. */
  on: boolean;
  /** "Last changed 3 days ago", or null before any link was made. */
  changed: string | null;
  t: WorkspaceDictionary;
}) {
  const { t, on } = props;
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState<Action | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const send = async (action: Action) => {
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/w/${props.slug}/alliance-link`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action }),
    }).catch(() => null);
    setBusy(false);
    setAsking(null);
    if (!res?.ok) {
      if (res?.status === 401) return setError(SIGNED_OUT);
      return setError(t[res?.status === 429 ? "alink.rateLimited" : "alink.failed"]);
    }
    const { path } = (await res.json()) as { path: string | null };
    setLink(path && `${window.location.origin}${path}`);
    router.refresh();
  };
  // A working link is replaced or turned off only after the question; the first link is made at once.
  const tap = (action: Action) => (on ? setAsking(action) : void send(action));

  return (
    <section aria-labelledby="alliance-link" className="drawn-card mt-6 max-w-2xl px-4 py-3">
      <h2 id="alliance-link" className="font-subhead text-display-sm">
        {t["alink.head"]}
      </h2>
      <p className="mt-1">{t["alink.lead"]}</p>
      <p className="mt-1 text-body-sm">{t["alink.never"]}</p>
      <p className="mt-3 font-semibold">{t[on ? "alink.on" : "alink.off"]}</p>
      {props.changed && <p className="text-body-sm text-ink/75">{props.changed}</p>}
      {link && <NewLink link={link} t={t} />}
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy}
          className={buttonClass(on ? "secondary" : "primary")}
          onClick={() => tap("make")}
        >
          {t[on ? "alink.replace" : "alink.make"]}
        </button>
        {on && (
          <button
            type="button"
            disabled={busy}
            className={buttonClass("secondary")}
            onClick={() => tap("off")}
          >
            {t["alink.turnOff"]}
          </button>
        )}
      </div>
      {error && <RefusalLine text={error} className="mt-2 font-semibold text-seal" />}
      {asking && (
        <AskSheet
          id="alliance-link-ask"
          question={t[asking === "make" ? "alink.ask.replace" : "alink.ask.off"]}
          yes={t[asking === "make" ? "alink.replace" : "alink.turnOff"]}
          no={t["alink.keep"]}
          busy={busy}
          seal
          onAnswer={(yes) => (yes ? void send(asking) : setAsking(null))}
        >
          <p className="mt-2">{t["alink.ask.stops"]}</p>
        </AskSheet>
      )}
    </section>
  );
}
