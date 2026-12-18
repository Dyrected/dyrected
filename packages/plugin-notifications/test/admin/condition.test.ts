import { describe, expect, it } from "vitest";
import { evaluateJexlSync } from "@dyrected/core";
import { compileCondition, parseCondition, type FieldInfo } from "../../src/admin/tabs/rules/condition.js";

const fields: FieldInfo[] = [{ name: "status", type: "select" }, { name: "total", type: "number" }, { name: "paid", type: "boolean" }, { name: "note", type: "text" }];

describe("condition builder", () => {
  it("fires once on an update, when the field becomes the value", () => {
    const expression = compileCondition({ mode: "becomes", field: "status", value: "paid" }, "update", fields);
    expect(expression).toBe("doc.status == 'paid' && previous.status != 'paid'");
    expect(evaluateJexlSync(expression, { doc: { status: "paid" }, previous: { status: "new" } })).toBe(true);
    expect(evaluateJexlSync(expression, { doc: { status: "paid" }, previous: { status: "paid" } })).toBe(false);
  });

  it("only checks the document on create and delete", () => {
    expect(compileCondition({ mode: "becomes", field: "status", value: "paid" }, "create", fields)).toBe("doc.status == 'paid'");
  });

  it("writes numbers and booleans as such, and quotes everything else safely", () => {
    expect(compileCondition({ mode: "becomes", field: "total", value: "100" }, "create", fields)).toBe("doc.total == 100");
    expect(compileCondition({ mode: "becomes", field: "paid", value: "TRUE" }, "create", fields)).toBe("doc.paid == true");
    const tricky = compileCondition({ mode: "becomes", field: "note", value: "it's a \\ test" }, "create", fields);
    expect(evaluateJexlSync(tricky, { doc: { note: "it's a \\ test" } })).toBe(true);
  });

  it("reads its own output back into the simple controls, and leaves anything else as custom", () => {
    for (const draft of [
      { mode: "becomes", field: "status", value: "paid" },
      { mode: "becomes", field: "total", value: "100" },
      { mode: "becomes", field: "note", value: "it's" },
    ] as const) {
      for (const event of ["create", "update"] as const) {
        expect(parseCondition(compileCondition(draft, event, fields), event, fields)).toEqual(draft);
      }
    }
    expect(parseCondition("", "create", fields)).toEqual({ mode: "always" });
    expect(parseCondition("doc.total > 100", "create", fields)).toEqual({ mode: "custom", expression: "doc.total > 100" });
    expect(parseCondition("doc.status == 'paid' && doc.total > 1", "create", fields)).toMatchObject({ mode: "custom" });
  });
});
