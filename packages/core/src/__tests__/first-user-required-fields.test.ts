import { describe, expect, it } from "vitest";
import { createDyrectedApp } from "../app.js";
import { defineConfig } from "../index.js";
import { MockDatabaseAdapter } from "./mocks.js";

process.env.DYRECTED_JWT_SECRET ??= "test-secret";

describe("first-account required fields", () => {
  it("lists what a person has to type, including fields inside a row", async () => {
    const app = await createDyrectedApp(
      defineConfig({
        db: new MockDatabaseAdapter(),
        globals: [],
        collections: [
          {
            slug: "__admins",
            auth: true,
            fields: [
              { name: "name", type: "text", required: true, label: "Full name" },
              { type: "row", fields: [{ name: "team", type: "text", required: true }] },
              { name: "tenantKey", type: "text", required: true, admin: { hidden: true } },
              { name: "locale", type: "text", required: true, defaultValue: "en" },
              { name: "nickname", type: "text" },
            ],
          },
        ],
      }),
    );

    expect(await (await app.request("/api/collections/__admins/init")).json()).toEqual({
      initialized: false,
      requiredFields: [{ name: "name", label: "Full name" }, { name: "team" }],
    });
  });
});
