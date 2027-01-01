import { describe, expect, it } from "vitest";
import { applyFieldReadAccess } from "../utils/access-control.js";

const doc = {
  id: "1",
  title: "Hello",
  createdBy: "u1",
  updatedBy: "u1",
  provider_metadata: { api_key: "fake" },
  meta: { createdBy: "kept" },
};
const fields: any[] = [
  { name: "title", type: "text" },
  { name: "createdBy", type: "relationship", relationTo: "__admins" },
  { name: "meta", type: "object", fields: [{ name: "createdBy", type: "text" }] },
];
const read = (user: any, list = fields) => applyFieldReadAccess({ config: {} as any, fields: list, user, req: {} as any, doc }, doc);

describe("bookkeeping fields for visitors", () => {
  it("leaves them out of anonymous reads, but not an app's own nested field", async () => {
    expect(await read(undefined)).toEqual({ id: "1", title: "Hello", meta: { createdBy: "kept" } });
  });

  it("keeps them for a signed-in user", async () => {
    expect(await read({ id: "u1" })).toMatchObject({ createdBy: "u1", provider_metadata: { api_key: "fake" } });
  });

  it("follows a field's own read rule when it has one", async () => {
    const open = [{ name: "createdBy", type: "text", access: { read: true } }] as any[];
    expect(await read(undefined, open)).toHaveProperty("createdBy", "u1");
  });
});

describe("field rules inside a row", () => {
  it("removes what the row's rules forbid, and keeps a bookkeeping field made public there", async () => {
    const row = [
      {
        type: "row",
        fields: [
          { name: "title", type: "text" },
          { name: "meta", type: "json", access: { read: false } },
          { name: "createdBy", type: "text", access: { read: true } },
        ],
      },
    ] as any[];
    const result = await read(undefined, row);
    expect(result).not.toHaveProperty("meta");
    expect(result).toHaveProperty("createdBy", "u1");
  });
});
