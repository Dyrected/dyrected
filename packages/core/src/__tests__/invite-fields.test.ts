import { describe, expect, it } from "vitest";
import { InMemoryAdapter } from "./mocks.js";
import { createDyrectedApp } from "../app.js";
import { signCollectionToken } from "../auth/token.js";
import { defineCollection, defineConfig } from "../index.js";
import { findInviteFieldProblems } from "../utils/invite-fields.js";

const users = (inviteFields: string[]) =>
  defineCollection({
    slug: "users",
    auth: { inviteFields, urls: { invite: "https://www.example.com/join" } },
    access: { create: () => true },
    fields: [
      { name: "name", type: "text", label: "Your name", required: true },
      { name: "title", type: "text", label: "Job title" },
      { name: "team", type: "select", options: ["Kitchen", "Front"] },
      { name: "avatar", type: "relationship", relationTo: "users" },
    ],
  });

async function setup(data: Record<string, unknown> = {}) {
  process.env.DYRECTED_JWT_SECRET = "test-secret";
  const db = new InMemoryAdapter();
  const app = await createDyrectedApp(
    defineConfig({ collections: [users(["name", "title", "team"])], globals: [], db }),
  );
  await db.create({ collection: "users", data: { id: "u1", email: "ada@test.com", status: "pending", ...data } });
  const token = await signCollectionToken({ sub: "ada@test.com", email: "ada@test.com", collection: "users", purpose: "invite" });
  const verify = async () =>
    (await app.request(`/api/collections/users/tokens/verify?token=${token}&purpose=invite`)).json() as Promise<any>;
  const accept = (extra: Record<string, unknown>) =>
    app.request("/api/collections/users/accept-invite", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, password: "long-enough-1", ...extra }),
    });
  return { db, verify, accept };
}

describe("auth.inviteFields", () => {
  it("tells the invitation screen which fields to ask for", async () => {
    const { verify } = await setup();

    expect((await verify()).inviteFields).toEqual([
      { name: "name", label: "Your name", type: "text", required: true },
      { name: "title", label: "Job title", type: "text", required: false },
      { name: "team", label: "team", type: "select", required: false, options: [{ label: "Kitchen", value: "Kitchen" }, { label: "Front", value: "Front" }] },
    ]);
  });

  it("does not ask for what the invite already filled in", async () => {
    const { verify } = await setup({ name: "Ada", title: "Baker" });

    expect((await verify()).inviteFields.map((field: any) => field.name)).toEqual(["team"]);
  });

  it("refuses to accept without a required one, and saves them when given", async () => {
    const { accept, db } = await setup();

    const refused = await accept({ title: "Baker" });
    expect(refused.status).toBe(400);
    expect(((await refused.json()) as any).message).toBe("Your name is required.");

    expect((await accept({ name: "Ada", title: "Baker" })).status).toBe(201);
    expect(await db.findOne({ collection: "users", id: "u1" })).toMatchObject({ name: "Ada", title: "Baker" });
  });

  it("explains a name that can't be asked for", () => {
    const problems = findInviteFieldProblems([users(["nickname", "roles", "avatar"])]);

    expect(problems).toEqual([
      'users: auth.inviteFields names "nickname", which is not a field of this collection.',
      'users: auth.inviteFields names "roles", which an invitee can never set. Remove it from the list.',
      'users: auth.inviteFields names "avatar", a relationship field. Use a text, textarea, email, url, number, boolean, date, select or radio field.',
    ]);
  });
});

describe("findInviteFieldProblems", () => {
  const collection = (field: Record<string, unknown>) =>
    ({ slug: "users", auth: { inviteFields: [field.name] }, fields: [field] }) as any;

  it("refuses fields the invitation screen could never save or show", () => {
    expect(findInviteFieldProblems([collection({ name: "workspaceId", type: "text" })])[0]).toContain("can never set");
    expect(
      findInviteFieldProblems([collection({ name: "org", type: "text" })], { tenantField: "org" } as any)[0],
    ).toContain("can never set");
    expect(findInviteFieldProblems([collection({ name: "team", type: "radio", options: () => [] })])[0]).toContain("runtime");
    expect(
      findInviteFieldProblems([collection({ name: "teams", type: "select", options: ["a"], hasMany: true })])[0],
    ).toContain("hasMany");
  });
});

