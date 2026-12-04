// /admin's New alliances card (D130, issue 453), re-exported as `copy.admin.invites`. English only (D48).
export const invitesAdminCopy = {
  title: "New alliances",
  help: "Invite an alliance's leadership, or answer their request for a Desk. The link works once, for 7 days. Their leader signs in with Discord, picks the server and the roles, and gets the Officers' Desk with the defaults for new alliances.",
  create: {
    head: "Invite an alliance",
    alliance: "Alliance",
    button: "Create the invite link",
    none: "Every tracked alliance already has a workspace.",
  },
  link: {
    head: "Invite link for {alliance}",
    help: "Send it to the alliance's R5 or R4, on Discord or in game mail. It works once, until {date}. This page shows it only now: a new link cancels this one.",
    approvedHead: "Approved: {alliance}",
    approvedHelp:
      "They see Continue when they open their request page again. If they have not opened the Desk in a few days, send them the link: it works once, until {date}. This page shows it only now.",
    show: "Show the link",
    message:
      "Hello! {alliance} is invited to the Officers' Desk on LAPTracker, a free private page for your alliance's leadership.\nOpen this link and sign in with Discord: {url}\nIt works once, until {date}.",
    copyMessage: "Copy the message",
    copy: "Copy the link",
    copied: "Copied.",
  },
  invites: {
    head: "Invite links",
    none: "No invite link yet.",
    made: "made {date}",
    cancel: "Cancel the link",
    cancelAsk: "Cancel the invite link for {alliance}? It stops working at once.",
    state: {
      waiting: "not used yet · works until {date}",
      signedIn: "{name} signed in with Discord · works until {date}",
      server: "{name} picked the server; roles next · works until {date}",
      used: "Desk made {date}: /w/{slug}",
      expired: "expired {date}",
      cancelled: "cancelled",
    },
  },
  requests: {
    head: "Requests",
    none: "No request yet.",
    line: "{alliance} · {player} · says {claimed} · {date}",
    approve: "Approve and make the link",
    decline: "Decline",
    reason: "Reason shown to them (optional)",
    declineYes: "Decline the request",
    approved: "Approved {date}",
    declined: "Declined {date}",
    more: "Showing the newest {n}. Requests never answered are deleted after 30 days.",
    /** "Delete as spam" (issue 1246): D123's question and Undo. */
    spam: {
      label: "Delete as spam",
      ask: "Delete the request from {player} for {alliance} as spam?",
      detail:
        "It leaves this list, and {alliance} can send a new request at once. They are not told: their request page still says it is waiting.",
      confirm: "Delete",
      deleting: "Deleting…",
      keep: "Keep it",
      failed: "Could not delete the request. Try again.",
      done: "Request from {player} deleted as spam.",
      undo: "Undo",
      undoFailed: "Could not undo: the request stays deleted.",
    },
  },
  claimed: { r5: "R5 (leader)", r4: "R4" },
  roster: {
    found: "Roster says: {rank}, seen {date}",
    notFound: "Name not found in the roster",
    noRank: "in the alliance",
    r5AsR4: "Says R5, but the roster lists {rank}. Worth a check before you approve.",
  },
  discordLine:
    "Desk requested: {alliance} · {player} says {claimed} · {roster}. Answer it on /admin#new-alliances.",
  deskMade:
    "Desk made: {alliance} now has its Officers' Desk at /w/{slug}. It shows on /admin#new-alliances.",
  errors: {
    has_workspace: "This alliance already has a workspace.",
    decided: "This request was already answered.",
    not_found: "Not found. Reload the page.",
    unauthorized: "The PIN is wrong.",
    rate_limited: "Too many tries. Wait 15 minutes.",
    failed: "Something went wrong. Try again.",
  },
} as const;
