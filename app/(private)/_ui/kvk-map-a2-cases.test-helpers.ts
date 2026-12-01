// The approved A2 prototype's invented "saturday" case (orchestrator-tools/design, a2-fixed; read from its
// `window.__a2`): 93 members with places in and round the mud, and three other alliances. Invented names and
// places only. `many` is the review panel's 558-member case of 2026-11-30: six copies, copy k moved by
// ((k·137) mod 300) − 150 on X and ((k·211) mod 300) − 150 on Y, kept on the grid, names suffixed by k.
import { clusterAt, data, dot } from "./kvk-map-true-scale.test-helpers";
import type { SceneData } from "./kvk-map-view";

const SATURDAY: [string, number, number][] = [
  ["Amberbasket", 512, 506],
  ["Amberbobbin", 512, 509],
  ["Amberbutton", 512, 503],
  ["Amberclasp", 488, 491],
  ["Amberladle", 494, 512],
  ["Amberlantern", 497, 512],
  ["Amberspindle", 500, 512],
  ["Barleycandle", 524, 518],
  ["Barleykettle", 527, 518],
  ["Barleyladle", 530, 518],
  ["Barleyspindle", 533, 518],
  ["Barleythimble", 527, 521],
  ["Bramblecandle", 530, 521],
  ["Bramblekettle", 533, 521],
  ["Brambleladle", 524, 524],
  ["Bramblelantern", 527, 524],
  ["Brambleneedle", 530, 524],
  ["Cinderbasket", 533, 524],
  ["Cinderkettle", 524, 527],
  ["Cinderlantern", 530, 527],
  ["Cinderquill", 533, 527],
  ["Cinderspindle", 524, 530],
  ["Cinderthimble", 527, 530],
  ["Copperbobbin", 468, 520],
  ["Copperkettle", 465, 520],
  ["Copperneedle", 462, 520],
  ["Copperquill", 468, 523],
  ["Fernbutton", 530, 462],
  ["Ferncandle", 450, 477],
  ["Fernkettle", 476, 548],
  ["Fernladle", 548, 548],
  ["Fernlantern", 480, 554],
  ["Fernquill", 483, 554],
  ["Flintbasket", 486, 554],
  ["Flintclasp", 492, 554],
  ["Flintquill", 495, 554],
  ["Grandmother of the Long Winter", 498, 554],
  ["Greyladle", 501, 554],
  ["Greyspindle", 480, 557],
  ["Hazelbasket", 446, 470],
  ["Hazelneedle", 446, 473],
  ["Hazelthimble", 446, 476],
  ["Juniperclasp", 554, 521],
  ["Juniperladle", 318, 640],
  ["Juniperquill", 321, 640],
  ["Juniperspindle", 327, 640],
  ["Juniperthimble", 330, 640],
  ["Lindenbasket", 333, 640],
  ["Lindencandle", 336, 640],
  ["Lindenkettle", 339, 640],
  ["Lindenlantern", 318, 643],
  ["Marshcandle", 321, 643],
  ["Marshneedle", 324, 643],
  ["Marshquill", 327, 643],
  ["Marshthimble", 330, 643],
  ["Mossbasket", 333, 643],
  ["Mossclasp", 336, 643],
  ["Mosslantern", 339, 643],
  ["Mossneedle", 318, 646],
  ["Mossquill", 321, 646],
  ["Ochrebasket", 324, 646],
  ["Ochrebobbin", 327, 646],
  ["Ochreclasp", 330, 646],
  ["Ochrelantern", 333, 646],
  ["Ochrequill", 339, 646],
  ["Rowanbutton", 318, 649],
  ["Rowankettle", 321, 649],
  ["Rowanlantern", 418, 842],
  ["Rowanneedle", 655, 742],
  ["Rowanquill", 742, 606],
  ["Sablebasket", 806, 402],
  ["Sablelantern", 640, 250],
  ["Sableneedle", 452, 238],
  ["Saltkettle", 246, 300],
  ["Saltlantern", 158, 468],
  ["Saltquill", 132, 778],
  ["Slatebobbin", 604, 900],
  ["Slatebutton", 880, 700],
  ["Slatecandle", 352, 120],
  ["Slatekettle", 742, 160],
  ["Slatequill", 590, 640],
  ["Thistlebobbin", 350, 410],
  ["Thistlebutton", 9, 988],
  ["Thistleclasp", 992, 975],
  ["Thistlekettle", 985, 24],
  ["Thistlelantern", 14, 22],
  ["Thistlespindle", 500, 996],
  ["Willowcandle", 6, 560],
  ["Willowclasp", 994, 500],
  ["Willowkettle", 560, 5],
  ["Willowlantern", 875, 250],
  ["Willowneedle", 176, 834],
  ["Бабушка Ветка", 280, 998],
];
const CLUSTERS: [string, number, number, number][] = [
  ["BRK", 88, 772, 846],
  ["MSH", 64, 226, 168],
  ["TIN", 91, 846, 246],
];

const onGrid = (n: number) => Math.min(998, Math.max(2, n));
const clusters = () => CLUSTERS.map(([tag, n, x, y]) => clusterAt(tag, n, x, y));

export const saturday = (): SceneData =>
  data(
    SATURDAY.map(([name, x, y], i) => ({ ...dot(i + 1, x, y), name })),
    clusters(),
  );

export const many = (): SceneData =>
  data(
    Array.from({ length: 6 }, (_, k) =>
      SATURDAY.map(([name, x, y], i) => ({
        ...dot(
          k * 1000 + i + 1,
          onGrid(x + ((k * 137) % 300) - 150),
          onGrid(y + ((k * 211) % 300) - 150),
        ),
        name: `${name}${k}`,
      })),
    )
      .flat()
      .sort((a, b) => a.name.localeCompare(b.name)),
    clusters(),
  );
