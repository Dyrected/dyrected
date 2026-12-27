import { describe, expect, it } from "vitest";
import { findForbiddenAggregateFields, findPathKeys } from "../utils/request-fields.js";

const config = { collections: [], globals: [] } as never;
const users = {
  slug: "users",
  auth: true,
  fields: [
    { name: "email", type: "email" },
    { name: "plan", type: "text" },
    { name: "salary", type: "number", access: { read: () => false } },
    { name: "profile", type: "object", fields: [{ name: "city", type: "text" }, { name: "note", type: "text", access: { read: () => false } }] },
  ],
} as never;

const forbidden = (aggregates: Record<string, unknown>, groupBy?: string) =>
  findForbiddenAggregateFields({ config, collection: users, aggregates, groupBy });

describe("fields a request may aggregate on", () => {
  it.each(["password", "salt", "resetPasswordToken", "$ROOT", "made_up", "salary", "profile.note"])("refuses %s", async (field) => {
    await expect(forbidden({ a: { distinct: field } })).resolves.toEqual([field]);
    await expect(forbidden({ a: { count: "*" } }, field)).resolves.toEqual([field]);
  });

  it("allows readable fields, system fields and a plain count", async () => {
    await expect(forbidden({ a: { distinct: "plan" }, b: { max: "createdAt" }, c: { count: "*" } }, "profile.city")).resolves.toEqual([]);
  });

  it("finds update keys that are paths into a field", () => {
    expect(findPathKeys({ title: "a", "profile.role": "admin", "roles[0]": "admin" })).toEqual(["profile.role", "roles[0]"]);
  });
});
