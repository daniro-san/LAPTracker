import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { en } from "@/lib/copy";
import { textOf } from "@/lib/html.test-helpers";
import { fill } from "@/lib/words";

import { PulseSplit } from "./PulseSplit";

const labels = new Map([
  [1, "[IRT] Iron Thistle"],
  [2, "[MNW] Moonwake"],
]);

describe("an interval's split by alliance (D158 rule 7 (b))", () => {
  it("draws a loss as 0, so the shares are of the gains and none passes 100 %, and names who lost", () => {
    // +100 and −20: the interval's net is 80, but the bars and shares are of the 100 gained.
    const html = renderToStaticMarkup(
      createElement(PulseSplit, {
        parts: [
          { unionId: 1, kills: 100 },
          { unionId: 2, kills: -20 },
        ],
        kills: 80,
        read: [1, 2],
        times: { from: "10:45", to: "11:00" },
        labels,
        copy: en,
        locale: "en-GB",
      }),
    );
    const text = textOf(html);
    // The list's shares: after the biggest alliance's line, which names the same 100 %.
    const list = text.slice(text.indexOf(fill(en.ledger.splitKey, { kills: "100" })));
    const shares = [...list.matchAll(/(\d+)%/g)].map((m) => Number(m[1]));
    expect(shares).toEqual([100, 0]);
    expect(text).toContain(fill(en.ledger.splitKey, { kills: "100" }));
    expect(text).toContain(fill(en.ledger.splitLossPart, { names: "[MNW] Moonwake" }));
    // The sum line keeps the interval's own net figure, the one its column draws.
    expect(text).toContain(fill(en.ledger.splitSum, { kills: "80", span: "10:45–11:00" }));
  });

  it("opens a fight-clock slot as its total, its biggest alliance and every alliance linked to its members by kills (issue 903)", () => {
    const html = renderToStaticMarkup(
      createElement(PulseSplit, {
        parts: [
          { unionId: 2, kills: 30 },
          { unionId: 1, kills: 90 },
        ],
        kills: 120,
        read: [1, 2, 3],
        times: { from: "12:30", to: "12:45" },
        labels: new Map([...labels, [3, "[OAK] Oakheart"]]),
        copy: en,
        locale: "en-GB",
        href: (unionId) => `/events/7/alliances/${unionId}?sort=killsDelta#members`,
      }),
    );
    const text = textOf(html);
    expect(text).toContain(fill(en.ledger.splitSum, { kills: "120", span: "12:30–12:45" }));
    expect(text).toContain(
      fill(en.ledger.splitBiggest, { name: "[IRT] Iron Thistle", kills: "90", share: "75%" }),
    );
    // Most kills first, each row a link to that alliance's members sorted by kills.
    expect([...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]?.replace(/&amp;/g, "&"))).toEqual([
      "/events/7/alliances/1?sort=killsDelta#members",
      "/events/7/alliances/2?sort=killsDelta#members",
    ]);
    expect(text).toContain(fill(en.ledger.splitCounted, { n: 2, total: 3 }));
    // On D173's figures an alliance left out may have been read: it is not in the total (issue 1124).
    expect(text).toContain(fill(en.ledger.noTotal, { list: "[OAK] Oakheart" }));
  });
});
