import { describe, expect, it, vi } from "vitest";
import { matchesActionCondition } from "./action-condition.js";

describe("matchesActionCondition", () => {
  it("reads the record's fields and the user", () => {
    expect(matchesActionCondition("status == 'new'", { status: "new" }, null)).toBe(true);
    expect(matchesActionCondition("status === 'new'", { status: "baking" }, null)).toBe(false);
    expect(matchesActionCondition("doc.owner == user.id", { owner: "a" }, { id: "a" })).toBe(true);
  });

  it("allows actions with no condition and refuses broken ones", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(matchesActionCondition(undefined, {}, null)).toBe(true);
    expect(matchesActionCondition("status ==", { status: "new" }, null)).toBe(false);
  });
});
