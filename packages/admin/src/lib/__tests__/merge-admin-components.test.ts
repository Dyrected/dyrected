import { afterEach, describe, expect, it, vi } from "vitest";
import { mergeAdminComponents, resetMergeAnnouncements } from "../merge-admin-components";

const A = () => null;
const B = () => null;
const C = () => null;

afterEach(() => {
  resetMergeAnnouncements();
  vi.restoreAllMocks();
});

describe("mergeAdminComponents", () => {
  it("combines registries and lets the one passed last win", () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const merged = mergeAdminComponents(
      { pages: { "notes.inbox": A }, fields: { "notes.stars": A } },
      undefined,
      { pages: { "notes.inbox": B, mine: C } },
    );
    expect(merged.pages).toEqual({ "notes.inbox": B, mine: C });
    expect(merged.fields).toEqual({ "notes.stars": A });
    expect(info).toHaveBeenCalledTimes(1);
    expect(info.mock.calls[0]![0]).toContain('"notes.inbox"');
  });

  it("says nothing when the same component is registered twice, and announces an override once", () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    mergeAdminComponents({ pages: { x: A } }, { pages: { x: A } });
    expect(info).not.toHaveBeenCalled();
    mergeAdminComponents({ pages: { y: A } }, { pages: { y: B } });
    mergeAdminComponents({ pages: { y: A } }, { pages: { y: B } });
    expect(info).toHaveBeenCalledTimes(1);
  });
});
