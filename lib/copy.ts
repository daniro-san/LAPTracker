// Every user-facing string (docs/DESIGN.md "Language-light rules"). Keys are stable identifiers; values
// are the English text. The public pages' strings (`en`) are also written in the languages of
// `LANGUAGES`, one translation per file in lib/i18n/ (D48); a page reads its request's dictionary through
// requestCopy or useCopy (app/_ui/locale.ts, LocaleProvider). The /brand page's text, the admin area's
// and the Discord messages' stay English: they live in sibling files and are re-exported in `copy`, so
// there is one import path.
// `{name}` is a placeholder filled by `fill()` from lib/words.ts; labels on public pages are at most two words. Symbols
// (signs, arrows, `#`) stay in the components so the blank dictionary keeps them visible.
import { adminCopy } from "./copy-admin-tracked";
import { alliancePageCopy } from "./copy-alliance-page";
import { balanceCopy } from "./copy-balance";
import { brandCopy } from "./copy-brand";
import { discordCopy } from "./copy-discord";
import { errorsCopy } from "./copy-errors";
import { flowCopy } from "./copy-flow";
import { killsContextCopy } from "./copy-kills-context";
import { kvkCopy } from "./copy-kvk";
import { liveCopy } from "./copy-live";
import { mergeCopy } from "./copy-merge";
import { raceCopy } from "./copy-race";
import { splitCopy } from "./copy-split";
import { standingCopy } from "./copy-standing";
import { alliancesCopy, statementCopy } from "./copy-statement";
import { tapCopy } from "./copy-tap";
import { warCopy } from "./copy-war";
import { weekKillsCopy } from "./copy-week-kills";

/** The public pages' strings in English: the source every other language's dictionary follows. */
export const en = {
  site: {
    name: "Event Ledger",
    shortName: "Ledger",
    description: "Event snapshots for server 325 alliances.",
    byline: "kept by the Old Grandmas",
    ledger: "Server 325 · Event Ledger",
    disclaimer:
      "Event Ledger is a fan-made community project for the Last Asylum Plague game. It is not an official 37Games or Eyu website, and it is not affiliated with Last Asylum Plague. Game names and artwork belong to their owners.",
    players: "Players",
    darkMode: "Dark mode",
    settings: "Settings",
    exactNumbers: "Exact numbers",
    events: "Events",
    /** The closed event selector on pages that span every event (the player pages). */
    allEvents: "All events",
    latest: "latest",
    manualRound: "Manual round",
    /** An event that keeps its generated name, by its date: `Event · Sat, Nov 21`. `{day}`: that date. */
    unnamedEvent: "Event · {day}",
    breadcrumb: "Breadcrumb",
    home: "Ledger",
    /** The first Tab stop of every public page: jumps past the header to `main`. */
    skip: "Skip to the ledger",
    disclaimerShort: "Fan-made. Not affiliated with 37Games, Eyu or Last Asylum Plague.",
    /** The footer's disclosure that opens the full `disclaimer`. */
    disclaimerMore: "More",
    /** The header's quiet link to /w, where alliance officers and members sign in with Discord (D131). */
    signIn: "Sign in",
    /** The same link in the footer, saying who it is for. */
    signInFooter: "Alliance officers and members: sign in",
    /** The accessible name of the public pages' fixed navigation (issue 899). */
    nav: "Pages",
    /** The navigation's link to the server fight clock. */
    fightClock: "Fight clock",
    /** The home page's link to the newest event when it is not the one shown and has readings:
     * `Newest event: Saturday, December 5`. `{event}`: its title or long date. */
    newestEvent: "Newest event: {event}",
    /** The same link while that event is still ahead with no reading: `Next event: Saturday, December 5`. */
    nextEvent: "Next event: {event}",
  },
  /** `/events` (issue 899): every public event, newest first. */
  eventIndex: {
    lead: "Every event on the ledger, newest first.",
    /** An event's type, beside its date. */
    kvk: "KvK",
    originOfChaos: "Origin of the Curse",
    /** Beside a future event's type while it has no reading yet. */
    upcoming: "upcoming",
  },
  /** Where a KvK was fought (issue 941, D174), as the owner set it, beside the KvK on /events and on its
   * event page; nothing while neither is set. Never inferred. A server attacks the other server after winning the week and defends at
   * home after losing it. */
  fought: {
    /** `{server}`: the other server's number. */
    attack: "Attack on server {server}",
    defence: "Defence at home",
    /** The side is blank and the server is set; a blank side itself is never named on a public page.
     * `{server}`: that server's number. */
    server: "Server {server}",
  },
  /** The words of one data row, at every depth. */
  ledger: {
    rank: "Rank",
    alliance: "Alliance",
    member: "Member",
    event: "Event",
    might: "Might",
    kills: "Kills",
    members: "Members",
    level: "Level",
    player: "Player",
    asOf: "As of {time}",
    details: "Details",
    change: "Change",
    serverTime: "Server time",
    yourTime: "Your time",
    ranking: "Ranking",
    joined: "joined",
    left: "left",
    was: "was {name}",
    since: "since {date}",
    /** The ledger's line under a big change since the previous event (issue 473): `since last event (Oct 24)`. */
    sinceLast: "since last event ({date})",
    acrossEvents: "Across events",
    toTop: "Back to top",
    showAll: "All events ({n})",
    myAlliance: "My alliance",
    names: "Names",
    alliances: "Alliances",
    /** The event's biggest gains and losses (#70). */
    movers: "Biggest changes in this event",
    /** Under a member Kills list of one alliance when its readings can't be compared across alliances (D173):
     * who its places are among. */
    killsBothLists: "Places include only members in this alliance at both readings.",
    /** After a member's name in a Kills list when the two readings list them in different alliances (D173):
     * their own gain, which no alliance total counts. */
    killsSwitched: "changed alliance",
    /** In place of `—` when a member Kills list (D173) is empty, by why (issue 1161): no member's gain is known
     * with a place, nobody gained any, or too many tie for the top places to list. */
    killsEmpty: {
      unknown: "Members' kills gained are not known for these readings.",
      none: "No member gained kills between these readings.",
      tied: "Too many members share the top places to show here.",
    },
    /** Over a kills list when the alliances' data times in one reading are more than 5 minutes apart (D173
     * point 3, `times_apart`): each alliance's own figure still shows. */
    killsTimesApart: "No places or total: the alliances' data is from different times.",
    /** The same when their data shares under 80% of the range's time (D173 point 3, `overlap`). */
    killsOverlap: "No places or total: the alliances' data doesn't cover enough of the same time.",
    /** The player page's section of every reading (#270): daily reads and events' Start and End. */
    /** Its summary line, the player's might change in percent: `You: +4.1% since Nov 9.` */
    progressMight: "You: {change} since {date}.",
    /** The same, when the chart's newest reading is an event's Start or End, after the last daily update: the
     * change stops at that update, as the change line under it says. */
    progressMightToDaily: "You: {change} since {date}, up to the last daily update.",
    /** After it, when both readings are of one alliance: the change of that alliance's typical member (the
     * median member). `{tag}` is `[OGs]`. */
    progressMedian: "Typical {tag} member: {percent}.",
    /** Beside a player's rank in an alliance's roster (`#34`): `in OGs`. `{tag}` is the alliance's tag. */
    rankIn: "in {tag}",
    /** Under the might chart: what the event bands and their hollow dots are, and the Start date of each. */
    progressEvents: "Event (Start to End), its readings as hollow dots: {dates}",
    /** Under the might chart. */
    progressWar: "Might often drops in war events. That is expected.",
    /** Fewer than two readings: no chart yet. */
    progressEmpty: "Not enough readings yet for a chart.",
    /** A chart's accessible name: `Might: 1.02B on Nov 9, 1.10B on Nov 16`. */
    chart: "{label}: {first} on {from}, {last} on {to}",
    ...liveCopy,
    ...warCopy,
    ...tapCopy,
  },
  /** Kills by time (2026-11-28): members ranked by kills gained between two of an event's readings. */
  killsRange: {
    /** The event page's section heading: every tracked alliance's members in one list. The alliance page
     * shows the picker in its member list while it sorts by kills. */
    serverTitle: "Server kills by time",
    intro:
      "Pick two readings of this event, taken every 15 minutes, to see the kills gained between them.",
    from: "From",
    to: "To",
    action: "Show",
    /** An option for a reading where the alliance (on the event page: every alliance) has no usable row. */
    notRead: "{time} · not read",
    /** The chosen range: `Start · 12:00 to 14:00 (server time)`. */
    span: "{from} to {to} ({zone})",
    total: "Kills gained",
    counted: "Members counted",
    alliancesCounted: "Alliances counted",
    /** Members missing from one of the two readings: listed with no number. */
    unpaired: "Not in both reads",
    /** Under the totals when some members are not counted (left or joined between the two readings). */
    notCounted: "{n} not counted: they left or joined between the two readings.",
    /** Event with several windows: members with no known kills gained in this list. It gives no reason. */
    left: "Not counted",
    /** Under the totals for a range other than Start to End. */
    allFights:
      "Kills gained count every fight in the chosen range, attacking or defending, including after the event's own time.",
    /** The quick ranges above the selects, and their group's name. */
    presets: "Quick ranges",
    lastHour: "Last hour",
    lastTwoHours: "Last 2 hours",
    wholeEvent: "Whole event",
    /** A KvK's quick range from its first sample at the KvK's own time to the End: `KvK (12:00 → End)`. */
    kvk: "KvK",
    /** A KvK's whole event, Start to End: the leaders' fights before the KvK opens included. Never "Pre-KvK",
     * which a war lead reads as "before the war" (issue 1161). */
    wholeKvk: "Whole KvK (from Start)",
    /** The compact rows' head over each member's kills at the later reading: `Total at 14:00`. */
    totalAt: "Total at {time}",
    /** Under "Alliances not read at that time". */
    unreadNote: "Their members are not in the totals or the ranking.",
    /** One of those alliances: `[OGs] · Members: 30`. */
    unreadMembers: "{tag} · Members: {n}",
    /** The event page's count of them. */
    /** The event page's alliances with no usable row at one of the two readings, left out of the totals. */
    unread: "Alliances not read at that time",
    /** The alliance has no usable row at a chosen reading. */
    missing: "This alliance has no reading at {time}.",
    /** The option of the latest reading while the event runs. The time is first: a phone cuts off the rest. */
    latest: "{time} · so far",
    /** An option for a time still ahead: the range runs to the latest reading until then. */
    ahead: "{time} · so far {latest}",
    /** D173: under the chosen range, its readings' own tracker data times, the earliest and latest of each:
     * `Tracker data: 11:58–12:01 to 13:59`. Kills show these, not when a run read them. */
    trackerSpan: "Tracker data: {from} to {to}",
    /** A link to the same range with the nearest reading the alliance has instead. */
    nearest: "Use {time}, the nearest reading",
    /** Beside every total of an event with several windows (D15, D160), and in its link previews and
     * Discord message. True whether or not a gain is unknown. */
    windows:
      "Changes in Might and Kills during the event count only inside its windows. Unknown kills are left out, so totals may be incomplete.",
    /** A reading between the event's windows is missing for the alliance. */
    gap: "A reading between this event's windows is missing for this alliance, so this range has no figures.",
    search: "Search members",
    searchAction: "Search",
    noMatch: "No member matches this name.",
    page: "Page {page} of {pages}",
    previous: "Previous",
    next: "Next",
  },
  /** Event vs event (D57, #177): two events' in-event changes side by side. */
  compare: {
    title: "Event vs event",
    /** The page's <title> and the event page's link target name: `Oct 24 vs Oct 31`. */
    versus: "{a} vs {b}",
    /** The event page's link and the picker's button. */
    action: "Compare",
    /** The compare page's way out: back to the event, alliance or player the comparison was opened from. */
    stop: "Back to the ledger",
    first: "First event",
    second: "Second event",
    swap: "Swap the events",
    /** Under the title: what each event's numbers are; a line from 640 px, a column below it (issue 906). */
    lead: "Each event's figures are its change from Start to End. The figures under \"vs\" are the second event's change minus the first's, and, when both went the same way, how many times the first it was.",
    /** Under the difference: the second change as a multiple of the first (`1.1×`), both the same way. */
    ratio: "{ratio} the first",
    allAlliances: "All alliances",
    /** Under the totals: how many alliances they cover. */
    counted: "{n} of {total} alliances, those with usable data in both events",
    /** Details: the reference values from the first event to the second. */
    between: "From one event to the other",
    notIn: "not in alliance",
    /** The player view (issue 199): no tracked alliance's roster of that event holds the player. */
    notTracked: "not in a tracked alliance",
    same: "Pick two different events.",
    onlyOne: "There is only one event to compare so far.",
  },
  /** The merge simulator (D84, #282): two alliances as one against the member cap; see lib/copy-merge.ts. */
  merge: mergeCopy,
  /** The member flow page (D89, #275): moves between tracked alliances; see lib/copy-flow.ts. */
  flow: flowCopy,
  /** The server balance page (D85, #283). */
  balance: balanceCopy,
  /** The alliance page's standing against the server (D90, #274). */
  standing: standingCopy,
  /** The alliance page's statement and joining card (D128, #479). */
  statement: statementCopy,
  /** Every alliance on the server (D133, #459): the list, the ledger's link, "Get today's details". */
  alliances: alliancesCopy,
  /** /alliances' "Race to #1" (#285): each top alliance's place today and in 4 weeks at this pace. */
  race: raceCopy,
  /** The public alliance page (#822): its head, growth card and member list. */
  alliancePage: alliancePageCopy,
  /** Member history (D60, #197): an alliance's rosters over time, each compared with the one before. */
  history: {
    title: "Member history",
    /** Under the title: what each card is. */
    lead: "Each card compares the member list with the one before it. Anyone who joined and left in between is not seen.",
    /** A card's head for a roster from the once-a-day read. */
    daily: "Daily update",
    /** Under a card's head: `since Nov 8, 06:01 server time`. */
    since: "since {time}",
    first: "First reading: nothing to compare yet.",
    noChange: "No member changes.",
    renamed: "Renamed",
    /** In a card's head, beside `+3 joined · −2 left`: how many members changed name. */
    renamedCount: "{n} renamed",
    /** Beside a member who left, when they are now in another tracked alliance. */
    nowIn: "now in {tag}",
    /** The filter links' group label and its first link. */
    show: "Show",
    all: "All",
    older: "Older",
    newest: "Newest",
    /** Nothing on this page matches the filter. */
    none: "Nothing of this kind on this page.",
    /** Copies the card's whole member list as tab-separated rows (name, might, kills). */
    copy: "Copy for spreadsheet",
    copied: "Copied",
    copyFailed: "Could not copy. Try again.",
    /** The player page's own history (issue 773): each reading of the player against the one before it. */
    playerTitle: "Day by day",
    /** Under its title. */
    playerLead: "Each line compares one reading of this player with the reading before it.",
    /** Under a line whose change spans days with no reading: `No reading since Nov 3. …`. */
    gap: "No reading since {date}. The player was in no alliance we read, or that day's read failed.",
    /** A line where the player is in another alliance than at the reading before: `Moved to [TmS] from [TRI]`. */
    moved: "Moved to {tag} from {from}",
    /** The player page's readings through one event: Start, each 15-minute reading, End (D69). */
    throughTitle: "Through the event",
    /** Under its title. */
    throughLead:
      "This player's might and kills at the event's Start, at each 15-minute reading of their alliance and at its End, each with the change since the reading before.",
    /** Under the list: neutral, no cause given for any change (D75). */
    throughNote:
      "Kills count every fight in that time, attacking or defending, including after the event's own end.",
    /** The event picker's label and its button. */
    throughPick: "Event",
    throughShow: "Show",
    /** A run of readings that changed neither figure: `10:15–14:00 · no change`. */
    throughStill: "no change",
    /** A reading where the alliance had no row or the player was not in it: `10:15 · no reading`. */
    throughMissing: "no reading",
    /** D173: beside a kills gain that starts at an earlier reading than the line before (readings between had
     * no known gain). */
    throughKillsSince: "since {time}",
    /** D173: under the End line's time, which is the tracker's data time of the player's End row, not when the
     * End was read. */
    throughEndTracker: "End · tracker data",
    /** The list's time column on the server's clock ("ST": server time). */
    throughTime: "Time (ST)",
    /** Above the list: the reading with the biggest kills rise, `kills +38.8K and might −5.2M`. */
    throughBiggest: "Biggest change: kills {kills} and might {might} between {from} and {to}.",
    /** Under the note, when a reading is stale. */
    throughStale: "Stale: the game's data was more than 20 minutes old.",
    /** On each Across events card whose event has 15-minute readings: opens "Through the event". */
    throughLink: "Minute by minute",
  },
  /** The header's settings menu (D38). */
  settings: {
    language: "Language",
    theme: "Theme",
    light: "Light",
    dark: "Dark",
    times: "Times",
    serverTime: "Server time",
    yourTime: "Your time",
    dates: "Dates",
    auto: "Auto",
  },
  /** Times are shown in server time, or in the viewer's own zone (D38), with these words after them. */
  time: { serverTime: "server time", yourTime: "your time" },
  status: {
    label: "Status",
    lastUpdated: "Last updated at {time}",
    lastFailed: "Last update failed at {time}",
    done: "done",
    partial: "partly done",
    failed: "failed",
    running: "Updating now",
    none: "Not updated yet",
    next: "Next update at {time}",
    byHand: "Run by hand by the admin",
    stale: "{n} stale",
    /** Rows whose After failed, counted apart from the stale ones (`status.failed` is the phase's word). */
    failedRows: "{n} failed",
    /** The capture window's labels (issue 180): `START 10:00 → END 13:01 server time`, when the Before
     * snapshot was taken and when the After was. */
    start: "Start",
    end: "End",
    /** The End's side of the capture window while the event runs: `END after 16:31 server time`. */
    endAfter: "after {time}",
    /** An event with several windows that lacks one's Start or End (D160). {n}: the windows, "1" or "1, 2". */
    windowsMissing:
      "Window {n} has no usable Start or End. These figures do not cover the whole event.",
    /** A window with a reading that lacks an alliance, or whose run was killed (D160). {n}: one window; each
     * has its own line. */
    windowsPartial:
      "A reading in window {n} is incomplete or was interrupted. Some figures can be blank or leave out part of the event.",
  },
  /** The banner shown while the game's data service does not answer (docs/decisions/D27). */
  upstream: {
    title: "Game data is delayed",
    body: "The data service is not answering, so these numbers may be out of date.",
    lastFresh: "Last fresh data at {time}",
  },
  fresh: {
    fresh: "Fresh",
    stale: "Stale",
    failed: "Failed",
    missing: "No data",
  },
  legend: {
    label: "Legend",
    up: "Up",
    down: "Down",
    same: "Same",
    stale: "Stale",
    rank: "Rank",
    rounded: "Rounded",
    /** The footnote mark `*` on a falling Might or Kills change when members left. */
    members: "Includes member changes",
    /** The same item when a `*` opens the split of the change it marks (D69 amendment, 2026-11-21). */
    membersTap: "Includes member changes: tap * for the split",
  },
  split: splitCopy,
  /** The lines under a kills gain: a member's might change, a KvK's part from its own time (issues 920, 924). */
  killsContext: killsContextCopy,
  /** Where the week's kills came from, on the player and alliance pages (issue 919). */
  weekKills: weekKillsCopy,
  /** The event page's KvK matchup (D152). */
  kvk: kvkCopy,
  /** Fighting in the mud per alliance on a finished KvK's page (issue 1005, D163 amendment 2026-11-29c). The
   * name stays English in every language: it is the players' own term. */
  kvkMud: {
    title: "Fighting in the mud",
    lead: "At each 15-minute reading of the KvK where some alliance was in the mud, per alliance: members whose city stood inside the Royal City's square around the castle, X and Y {lo}–{hi} (in the mud), and members with a place outside it who gained Kills by the next reading (fighting outside). Fight readings: readings with at least one of its members in the mud. From the tracker's alliance readings, the same for every alliance. A place can be old or repeat, and it does not show where a kill happened. This is never a score.",
    row: "{n} in the mud · {out} fighting outside · fight readings {m}",
    rowUnknown: "{n} in the mud · fighting outside not known · fight readings {m}",
    noPlaces: "There is no place data for this KvK: its readings did not store places.",
  },
  members: {
    search: "Member name",
    sort: "Sort",
    /** Sort chips: the figure's word, with ± for its change. */
    mightChange: "± Might",
    killsChange: "± Kills",
    byName: "A–Z",
    name: "Name",
    low: "Lowest might",
    high: "Highest might",
    clear: "Clear",
    clearAll: "Clear all",
    showAll: "Show all ({n})",
    /** Beside the member count while a filter is on. */
    shown: "{n} shown",
    highFirst: "Highest first",
    lowFirst: "Lowest first",
    joined: "Joined",
    left: "Left",
    /** Under the member list's Joined / Left chips while one is on: when the two member lists were read. */
    joinedReads: "In the member list at End ({to}), not at Start ({from}).",
    leftReads: "In the member list at Start ({from}), not at End ({to}).",
    /** The same two lines while the event has no End: its latest reading stands in for it. */
    joinedSoFar: "In the member list at the latest reading ({to}), not at Start ({from}).",
    leftSoFar: "In the member list at Start ({from}), not at the latest reading ({to}).",
    /** After a member's `—` kills change when one side's kills are unknown (D15 amendment, #692). */
    startUnknown: "Start unknown",
    endUnknown: "End unknown",
    /** In place of `endUnknown` while the event has no End. */
    latestUnknown: "Latest unknown",
    /** Added after it while the list is sorted by ± Kills, which counts the unknown figure as 0. */
    countedAsZero: "counted as 0",
    /** D173's `not_newer`, after a `—` gain: the member's second data time is not later than the first. */
    notNewer: "second data time isn't later",
  },
  /** The alliance's R5 and titled R4 officers: a section on the alliance page, a mark in the member list. */
  leadership: {
    title: "Leadership",
    leader: "Leader",
  },
  search: {
    title: "Players",
    placeholder: "Player name",
    submit: "Search",
    seen: "Seen",
    limit: "First {n}. Type more of the name to narrow it.",
    noMatch: "No player with that name. Check the spelling, or type part of the name.",
    /** Above the results: how many players matched. */
    results: "Results: {n}",
    /** Under the empty search field. */
    hint: "Type part of a player's name. Earlier names are found too.",
    pending: "Grandma is searching the ledger…",
    /** Under the empty search field (issue 906): the latest event's biggest member changes, the event linked
     * under it. */
    movers: "Biggest changes in the latest event",
  },
  errors: errorsCopy,
  empty: {
    kettle: "Nothing recorded yet. The kettle is on.",
    manualNotRun: "This round has not been run yet. The admin starts it by hand.",
    manualNoRows: "The run produced nothing. The admin runs it again by hand.",
    noEvents: "No events in the ledger yet.",
    noMembers: "Nobody here matches.",
  },
  /** The analytics question on public pages (D115): a small bar at the bottom, answered once per device. */
  consent: {
    /** The bar's accessible name. */
    label: "Cookies",
    body: "We use cookies to see how the site is used. You can say no; we'll still count visits without them.",
    accept: "Accept",
    decline: "Decline",
    /** The footer link that asks again. */
    choices: "Cookie settings",
  },
} as const;

/** A page's words: `en`'s keys, any text. */
type Strings<T> = { readonly [K in keyof T]: T[K] extends string ? string : Strings<T[K]> };
export type Dictionary = Strings<typeof en>;

/** One language's file (lib/i18n/): any of `en`'s keys, so a key added in English reads English until it
 * is translated (scripts/i18n-check.ts reports it); an extra or misspelt key fails tsc. */
type Partly<T> = { readonly [K in keyof T]?: T[K] extends string ? string : Partly<T[K]> };
export type Translation = Partly<typeof en>;

type Tree = { readonly [key: string]: string | Tree };

function overlay(base: Tree, over: Tree | undefined): Tree {
  return Object.fromEntries(
    Object.entries(base).map(([key, value]) => {
      const mine = over?.[key];
      if (typeof value === "string") return [key, typeof mine === "string" ? mine : value];
      return [key, overlay(value, typeof mine === "object" ? mine : undefined)];
    }),
  );
}

/** A translation with every missing key filled from English. */
export const withEnglish = (translation: Translation): Dictionary =>
  overlay(en, translation as Tree) as unknown as Dictionary;

/** The languages the public pages are written in (D48), in the switcher's order; the one registry. */
export const LANGUAGES = [
  "en",
  "es",
  "pt-BR",
  "fr",
  "de",
  "it",
  "nl",
  "sv",
  "pl",
  "ru",
  "uk",
  "tr",
  "zh-CN",
  "ja",
  "ko",
  "id",
  "vi",
  "th",
] as const;
export type Language = (typeof LANGUAGES)[number];

/** A `lang` cookie value on the list, else null. */
export const parseLanguage = (value: string | undefined): Language | null =>
  (LANGUAGES as readonly string[]).includes(value ?? "") ? (value as Language) : null;

const source = {
  ...en,
  admin: adminCopy,
  brand: brandCopy,
  discord: discordCopy,
} as const;

/** Bidi embeddings and overrides (U+202A–U+202E) and isolates (U+2066–U+2069): never needed in a name. */
const BIDI_CONTROLS = /[‪-‮⁦-⁩]/g;

/**
 * A player's name, or a title someone typed, set inside a sentence: its own bidi controls removed, then
 * wrapped in FSI … PDI (U+2068, U+2069), so an Arabic or Hebrew name, or one holding a direction control,
 * cannot close the isolation early or reorder the words, times and counts around it (ADV-12). For text
 * shown on a page; never for copied or exported text.
 */
export const isolate = (text: string) => `⁨${text.replace(BIDI_CONTROLS, "")}⁩`;

/** Pseudo-localisation (plan Phase 5f): every character but spaces and `{placeholders}` becomes `░`. */
export function blankCopy<T>(value: T): T {
  if (typeof value === "string") {
    return value
      .split(/(\{\w+\})/)
      .map((part) => (/^\{\w+\}$/.test(part) ? part : part.replace(/\S/g, "░")))
      .join("") as T;
  }
  if (Array.isArray(value)) return value.map(blankCopy) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, blankCopy(v)])) as T;
  }
  return value;
}

/**
 * The game's own UI words (DESIGN.md "Numbers first"): members read Might, Kills, Members and Level in the
 * game every day, so the blank dictionary keeps them. A language uses the game's word for them where its
 * glossary sources one, else the English (D52).
 */
const GAME_TERMS = ["might", "kills", "members", "level"] as const;

/** Every value blanked except the game's own terms. */
export function blankDictionary<T extends { ledger: Record<(typeof GAME_TERMS)[number], string> }>(
  dictionary: T,
): T {
  const blank = blankCopy(dictionary);
  const kept = Object.fromEntries(GAME_TERMS.map((k) => [k, dictionary.ledger[k]]));
  return { ...blank, ledger: { ...blank.ledger, ...kept } };
}

// The blank dictionary is for the ten-second test only: a dev-time switch, inert in production builds
// (NODE_ENV is "production" there) and never set on Vercel. NEXT_PUBLIC_ so client components see it.
export const BLANK =
  process.env.NEXT_PUBLIC_BLANK_COPY === "1" && process.env.NODE_ENV !== "production";

export const copy: typeof source = BLANK ? blankDictionary(source) : source;
