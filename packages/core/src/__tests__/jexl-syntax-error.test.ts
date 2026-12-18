import { describe, expect, it } from "vitest";
import { getJexlSyntaxError } from "../index.js";

describe("getJexlSyntaxError", () => {
  it("accepts expressions that parse, whether or not the names exist", () => {
    expect(getJexlSyntaxError("doc.total > 100 && doc.status == 'paid'")).toBeUndefined();
    expect(getJexlSyntaxError("somethingUnknown.field")).toBeUndefined();
  });

  it("explains an expression that cannot be read", () => {
    expect(getJexlSyntaxError("doc.total >")).toEqual(expect.any(String));
    expect(getJexlSyntaxError("doc.total > (")).toEqual(expect.any(String));
  });
});
