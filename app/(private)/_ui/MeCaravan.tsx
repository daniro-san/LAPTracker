"use client";

// "Caravan roles" on a member's own page (issue 1130, D179): the member asks their officers for a turn as
// Coachman, VIP or either, or withdraws the ask. Once asked, the page says only when and what: no position
// in a list and no promise (D75). The uid is the link's, the server's. Every control is 44 px or more;
// never in replay (ph-no-capture).
import { useRouter } from "next/navigation";
import { useState } from "react";

import { track } from "@/lib/analytics/events";
import { buttonClass } from "@/lib/brand/components/Button";
import type { SelfReportWords } from "@/lib/private/dictionary.self-report";
import type { CaravanAskRole } from "@/lib/schema-calendar";
import { fill } from "@/lib/words";

import { Choice } from "./CalendarFields";

type Line = { text: string; alert: boolean } | null;

/** The roles in the order offered (the schema's CARAVAN_ASK_ROLES; a type import keeps drizzle off the page). */
const ROLES = ["coach", "vip", "either"] as const satisfies readonly CaravanAskRole[];

type Send = { action: "ask"; role: CaravanAskRole } | { action: "withdraw" };

/** The send and its answer's line; the page is read again after a 200. */
function useAsk(slug: string, w: SelfReportWords) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [line, setLine] = useState<Line>(null);
  const send = async (body: Send) => {
    setBusy(true);
    const res = await fetch(`/api/w/${slug}/me/caravan`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => null);
    // The answer is read before the page is read again, as MeAway does.
    await res?.json().catch(() => null);
    setBusy(false);
    if (res?.ok) {
      const asked = body.action === "ask";
      track(
        "ws_caravan_ask_sent",
        asked ? { change: "ask", role: body.role } : { change: "withdraw" },
      );
      setLine({ text: w[asked ? "self.caravan.sent" : "self.caravan.withdrawn"], alert: false });
      return router.refresh();
    }
    // The link is no longer approved, Caravans was turned off, or they left: the page says why once read again.
    if (res?.status === 403 || res?.status === 409) return router.refresh();
    setLine({ text: w["self.failed"], alert: true });
  };
  return { busy, line, send };
}

/** The roles to pick from and Ask. */
function AskForm(props: { w: SelfReportWords; busy: boolean; onSend: (body: Send) => void }) {
  const { w } = props;
  const [role, setRole] = useState<CaravanAskRole | null>(null);
  return (
    <>
      <Choice
        legend={w["self.caravan.legend"]}
        name="me-caravan-role"
        value={role}
        options={ROLES.map((r) => ({ value: r, label: w[`self.caravan.role.${r}`] }))}
        onChange={setRole}
      />
      <p className="mt-3">
        <button
          type="button"
          disabled={props.busy || role === null}
          onClick={() => role && props.onSend({ action: "ask", role })}
          className={buttonClass("primary")}
        >
          {props.busy ? w["self.caravan.sending"] : w["self.caravan.ask"]}
        </button>
      </p>
    </>
  );
}

export function MeCaravan(props: {
  slug: string;
  words: SelfReportWords;
  /** The member's open ask: its role, and the day asked in the member's language ("Mon, Nov 30"). */
  ask: { role: CaravanAskRole; day: string } | null;
}) {
  const { words: w, ask } = props;
  const { busy, line, send } = useAsk(props.slug, w);
  return (
    <section aria-labelledby="me-caravan" className="ph-no-capture drawn-card mt-4 px-4 py-4">
      <h2 id="me-caravan" className="font-subhead text-display-sm">
        {w["self.caravan.head"]}
      </h2>
      <p className="mt-1 text-body-sm">{w["self.caravan.lead"]}</p>
      {ask ? (
        <>
          <p role="status" className="mt-2 font-semibold">
            {fill(w["self.caravan.state"], {
              day: ask.day,
              role: w[`self.caravan.role.${ask.role}`],
            })}
          </p>
          <p className="mt-1 text-body-sm">{w["self.caravan.ends"]}</p>
          <p className="mt-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => void send({ action: "withdraw" })}
              className={buttonClass("secondary")}
            >
              {busy ? w["self.caravan.sending"] : w["self.caravan.withdraw"]}
            </button>
          </p>
        </>
      ) : (
        <AskForm w={w} busy={busy} onSend={(body) => void send(body)} />
      )}
      {line && (
        <p
          role={line.alert ? "alert" : "status"}
          className={`mt-2 text-body-sm ${line.alert ? "font-semibold text-seal" : ""}`}
        >
          {line.text}
        </p>
      )}
    </section>
  );
}
