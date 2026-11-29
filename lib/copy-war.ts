// The event page's war sections (#271, #280): war turnout and kill share vs might share. Public, so every key is
// translated (D48); lib/copy.ts spreads it into ledger, so a key's path is still ledger.<key>.
export const warCopy = {
  /** The event page's section on kills gained by members (#271); no figure is about one person. */
  fought: "War turnout",
  /** The title while the event has no End: the figures are as of each alliance's latest sample. */
  foughtSoFar: "War turnout so far",
  /** Under the section's title: what the figures count. */
  foughtHelp:
    "Members who were in the alliance at Start and at End. Kills count attacking, defending and reinforcing, so a member who is hit can gain kills while offline.",
  /** The help line while the title is `foughtSoFar`: there is no End yet. */
  foughtSoFarHelp:
    "Members who were in the alliance at Start and at its latest reading. Kills count attacking, defending and reinforcing, so a member who is hit can gain kills while offline.",
  /** The first list: members with kills gained, as a share of the members in both reads. */
  withKills: "Members with kills gained",
  /** The second list: the alliance's five biggest kills gains, as a share of all its kills gained. */
  topShare: "Kills from the top 5 members",
  /** Under the second list's title: what its figure says. */
  topShareHelp:
    "Share of the kills made by the 5 biggest gainers. High: a few players did most of the fighting.",
  /** After that share: how many of the alliance's gainers it is the top of, `5 of 47`. */
  topBasis: "{top} of {n}",
  /** After that share, for an alliance with under 10 gainers: the figure is not ranked. */
  fewGainers: "few gainers",
  /** The event page's section after the war turnout (#280, D83): kill share against might share. */
  carried: "Kill share vs might share",
  /** Under the title: what the two shares are, and that kills count defending and reinforcing too (D83). */
  carriedHelp:
    "Each alliance's share of the kills, next to its share of the might. Kills its members in both lists gained from Start to End, might at Start. Kills count attacking, defending and reinforcing.",
  /** `{n}` alliances, their kills gained and their might at Start (all as compact numbers). */
  carriedTotal: "All {n} alliances: {kills} kills gained, {might} might at Start",
  /** The bar's key (D158): the one place "points" is spelled out; the axis under it reads -12 · 0 · +12. */
  carriedGapKey:
    "Bar: kill share minus might share, in percentage points. Right of 0: the kill share is higher.",
  /** In the section's place for an event with several windows, under its title (D83). */
  carriedWindows:
    "Kill share isn't shown for events with several windows, because members can change alliances between windows.",
  /** A row's figures. */
  carriedShares: "Might {might} · Kills {kills}",
  carriedTurnout: "{share} with kills",
  /** The ratio's range over the alliance's events: `1.8×–2.9× over 4 events`. */
  carriedSpread: "{low}–{high} over {n} events",
  /** The figure's meaning, and when the ratio's range is shown. */
  carriedRatioHelp:
    "+6 pts: the kill share is 6 points above the might share. With 3 events or more, the line under it gives the kill share as a multiple of the might share, lowest to highest.",
  /** After a gap in percentage points, `+6.1 pts`. */
  carriedPoints: "pts",
} as const;
