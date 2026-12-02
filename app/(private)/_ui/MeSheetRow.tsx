"use client";

// A form on a member's own page as one row (issue 914): its name, a one-line summary of what is saved, and ›;
// a tap opens the form in the sheet frame (DESIGN.md "Sheet frame"), so the page reads thanks first and the
// forms stay one tap away. The form inside says whether it holds unsaved changes (`useSheetDirty`), so every
// way of closing asks first. The row is at least 44 px.
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

import { Sheet, type SheetWords } from "@/lib/brand/components/Sheet";

const Dirty = createContext<(dirty: boolean) => void>(() => {});

/** A form in a MeSheetRow's sheet tells it whether it holds unsaved changes. */
export function useSheetDirty(dirty: boolean) {
  const set = useContext(Dirty);
  useEffect(() => set(dirty), [set, dirty]);
}

export function MeSheetRow(props: {
  id: string;
  head: string;
  summary: string;
  words: SheetWords;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  const close = () => {
    setOpen(false);
    setDirty(false);
  };
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className="tint-button flex min-h-11 w-full items-center gap-3 border-t border-rule px-4 py-3 text-left first:border-t-0"
      >
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-plum">{props.head}</span>
          <span className="block text-body-sm text-ink/75">{props.summary}</span>
        </span>
        <span aria-hidden="true" className="text-2xl leading-none text-plum">
          ›
        </span>
      </button>
      {open && (
        <Sheet
          labelledBy={`${props.id}-title`}
          title={props.head}
          words={props.words}
          dirty={dirty}
          onCancel={close}
        >
          <Dirty.Provider value={setDirty}>{props.children}</Dirty.Provider>
        </Sheet>
      )}
    </>
  );
}
