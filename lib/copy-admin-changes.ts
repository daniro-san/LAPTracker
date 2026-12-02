// /admin/changes, the patch notes (lib/patch-notes.ts), as `copy.admin.changes`. English only (D48).
export const changesAdminCopy = {
  title: "Patch notes",
  todo: {
    title: "Your to-do",
    help: "Every step only you can do, from every release, in one list. Done ones are folded at the bottom.",
    open: "{n} open",
    none: "Nothing open.",
    /** The closed fold that holds the done ones (issue 915). */
    done: "Done ({n})",
  },
  releases: {
    title: "Releases",
    help: "Newest first. Tap a release to open or close it.",
    prs: "Pull requests",
  },
} as const;
