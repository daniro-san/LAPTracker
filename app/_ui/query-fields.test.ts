import { describe, expect, it } from "vitest";

import { fieldsToSet } from "./query-fields";

describe("the fields an answer sets", () => {
  it("sets those still as they were sent, and keeps what was changed since", () => {
    const now = { from: "13:00", to: "end", q: "Bram OAK" };
    const sent = { from: "13:30", to: "end", q: "Ada" };
    expect(fieldsToSet(now, { from: "13:30", to: "14:00", q: "Ada" }, sent)).toEqual({
      to: "14:00",
    });
  });

  it("sets every field when the address changed without the form: Back, a quick range, a swap", () => {
    const now = { from: "13:00", to: "end" };
    expect(fieldsToSet(now, { from: "start", to: "14:00" }, undefined)).toEqual({
      from: "start",
      to: "14:00",
    });
  });

  it("keeps a newer choice whichever of two answers comes last", () => {
    const now = { q: "Cleo" };
    expect(fieldsToSet(now, { q: "Bram" }, { q: "Bram" })).toEqual({});
    expect(fieldsToSet(now, { q: "Ada" }, { q: "Ada" })).toEqual({});
  });

  it("sets a choice that the server did not take, when it was not changed since", () => {
    expect(fieldsToSet({ from: "later" }, { from: "start" }, { from: "later" })).toEqual({
      from: "start",
    });
  });
});
