// /admin's KvK opponent card (D152, issue 306), as `copy.admin.kvk`. English only (D48).
export const kvkAdminCopy = {
  title: "KvK opponent",
  help: "The server our server meets in a Saturday's KvK, and its alliances' tags. Saving the server reads its ranks board once and suggests its 15 largest alliances; you can also copy the tags from the game's KvK ranking. Each tag costs one call at the Start and one at the End.",
  /** The picker's label and one option: `Sat, Nov 28 · next` / `Sat, Nov 21`. */
  event: "KvK",
  next: "{day} · next",
  server: "Server",
  tags: "Tags (up to 15, separated by spaces or commas)",
  /** The server's ranks board suggestion (D155). */
  suggest: {
    /** `Suggested from server 326's ranks board, read 16:05 ST.` */
    from: "Suggested from server {server}'s ranks board, read {time} ST. Untick what you don't want, then press Save opponent.",
    failed: "Server {server}'s ranks board couldn't be read. Type the tags as before.",
    running: "Reading server {server}'s ranks board…",
    button: "Suggest tags",
    chips: "Suggested tags",
    /** One chip: `XQZ · 4.1B`. */
    chip: "{tag} · {might}",
    other: "Other tags (separated by spaces or commas)",
  },
  save: "Save opponent",
  saved: "Saved.",
  /** What is saved, beside what the form shows (issue 991): ticked suggestions are not saved until Save. */
  savedLabel: "Saved tags:",
  savedNone: "none",
  unsaved: "Not saved yet. Ticked and typed tags count only after you press Save opponent.",
  /** After the war: the tags can no longer change. */
  locked: "The war has started: the server and tags are kept as they were read.",
  result: "Result (only on /admin)",
  results: { won: "Won", lost: "Lost", none: "Not set" },
  reads: "Reads",
  /** One tag's line: `XQZ · Start: read (Enemy name) · End: not read yet`. */
  read: "{tag} · Start: {start} · End: {end}",
  state: {
    read: "read",
    readName: "read ({name})",
    stale: "stale",
    none: "not read yet",
  },
  /** What the Start does or did with the saved tags (issue 991); `time` is the Start in server time. */
  note: {
    noneBefore:
      "No tags are saved, so the Start at {time} ST will not read this opponent. Tick or type the tags, then press Save opponent.",
    noneAfter: "No tags were saved, so the opponent wasn't read for this KvK.",
    savedBefore: "{n} saved. The Start reads them at {time} ST.",
    readSome: "{n} saved. The Start read {read} of them.",
    readNone: "{n} saved, but the Start has not read any of them.",
  },
  errors: {
    bad_request:
      "Check the server (1–9999, not ours) and the tags (up to 15, 12 characters each, no spaces or / ? # %).",
    not_a_kvk: "That KvK is not offered any more. Reload the page.",
    no_opponent: "Save the server first.",
    opponent_read: "The Start already read this opponent: its server cannot change.",
    war_started: "The war has started: the server and tags can no longer change.",
    snapshot_running: "A Start or End is running now. Try again in a few minutes.",
    failed: "That did not save. Try again.",
  },
} as const;

/** /admin's "Where we fought" card (issue 941, D174), as `copy.admin.fought`. English only (D48). */
export const foughtAdminCopy = {
  title: "Where we fought",
  help: "For each scheduled event, whether we attacked or defended (KvK only) and the server it was fought on. Blank until you set it; nothing is worked out from places or results. The officers' KvK debrief shows it.",
  event: "Event",
  /** One option: `Sat, Nov 28 · KvK` / `Sat, Dec 5 · Origin of the Curse`. */
  option: "{day} · {kind}",
  kinds: { kvk: "KvK", ooc: "Origin of the Curse" },
  side: "Side",
  sides: { attack: "Attack", defence: "Defence", none: "Not set" },
  /** An Origin of the Curse has a server but no side (owner, 2026-11-30). */
  oocNoSide: "Origin of the Curse has no side: set the server only.",
  server: "Fought on server (blank: not set)",
  save: "Save",
  saved: "Saved.",
  errors: {
    bad_request: "Check the server (1–9999).",
    not_found: "That event is not offered any more. Reload the page.",
    no_side: "Origin of the Curse has no side: set the server only.",
    attack_needs_server: "An attack is on another server: type its number.",
    defence_at_home: "A defence is on our own server: leave the server blank or type ours.",
    failed: "That did not save. Try again.",
  },
} as const;
