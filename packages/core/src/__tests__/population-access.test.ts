import { describe, it, expect } from "vitest";
import { createDyrectedApp } from "../app.js";
import { defineConfig, defineCollection } from "../index.js";
import { signCollectionToken } from "../auth/token.js";
import { InMemoryAdapter } from "./mocks.js";

process.env.DYRECTED_JWT_SECRET = "my-test-secret-that-is-at-least-32-chars-long";

describe("Cross-Collection & Field-Level Access in Relationship & Join Population", () => {
  it("keeps only the ID of a related document the user cannot read", async () => {
    const db = new InMemoryAdapter();

    db.seed("authors", [
      { id: "author-public", name: "Alice", isPrivate: false },
      { id: "author-secret", name: "Bob (Secret Agent)", isPrivate: true },
    ]);

    db.seed("posts", [
      { id: "post-1", title: "Post by Alice", author: "author-public" },
      { id: "post-2", title: "Post by Bob", author: "author-secret" },
    ]);

    const config = defineConfig({
      collections: [
        defineCollection({
          slug: "posts",
          fields: [
            { name: "title", type: "text" },
            { name: "author", type: "relationship", relationTo: "authors" },
          ],
        }),
        defineCollection({
          slug: "authors",
          access: {
            // Only allow reading non-private authors
            read: ({ doc }) => !doc?.isPrivate,
          },
          fields: [
            { name: "name", type: "text" },
            { name: "isPrivate", type: "boolean" },
          ],
        }),
      ],
      globals: [],
      db,
    });

    const app = await createDyrectedApp(config);

    // Fetch post-1 (public author)
    const res1 = await app.request("/api/collections/posts/post-1?depth=1");
    const doc1 = await res1.json();
    expect(res1.status).toBe(200);
    expect(doc1.author).toBeDefined();
    expect(doc1.author.name).toBe("Alice");

    // Fetch post-2 (secret author) -> PopulationService should sanitize/strip inaccessible author
    const res2 = await app.request("/api/collections/posts/post-2?depth=1");
    const doc2 = await res2.json();
    expect(res2.status).toBe(200);
    expect(doc2.author).toBe("author-secret");
  });

  it("strips protected fields on related documents via applyFieldReadAccess", async () => {
    const db = new InMemoryAdapter();

    db.seed("authors", [
      { id: "author-1", name: "Alice", email: "alice@example.com", secretPhone: "555-0199" },
    ]);

    db.seed("posts", [
      { id: "post-1", title: "My Post", author: "author-1" },
    ]);

    const config = defineConfig({
      collections: [
        defineCollection({
          slug: "posts",
          fields: [
            { name: "title", type: "text" },
            { name: "author", type: "relationship", relationTo: "authors" },
          ],
        }),
        defineCollection({
          slug: "authors",
          fields: [
            { name: "name", type: "text" },
            { name: "email", type: "email" },
            {
              name: "secretPhone",
              type: "text",
              access: {
                // Deny reading secretPhone
                read: () => false,
              },
            },
          ],
        }),
      ],
      globals: [],
      db,
    });

    const app = await createDyrectedApp(config);

    const res = await app.request("/api/collections/posts/post-1?depth=1");
    const doc = await res.json();

    expect(res.status).toBe(200);
    expect(doc.author).toBeDefined();
    expect(doc.author.name).toBe("Alice");
    expect(doc.author.email).toBe("alice@example.com");
    // secretPhone must be omitted from populated author document
    expect(doc.author.secretPhone).toBeUndefined();
  });

  it("filters joined documents with collection read access rules", async () => {
    const db = new InMemoryAdapter();

    db.seed("companies", [
      { id: "comp-1", name: "Acme Corp" },
    ]);

    db.seed("invoices", [
      { id: "inv-1", company: "comp-1", title: "Public Invoice", isConfidential: false },
      { id: "inv-2", company: "comp-1", title: "Confidential Invoice", isConfidential: true },
    ]);

    const config = defineConfig({
      collections: [
        defineCollection({
          slug: "companies",
          fields: [
            { name: "name", type: "text" },
            {
              name: "invoices",
              type: "join",
              collection: "invoices",
              on: "company",
            },
          ],
        }),
        defineCollection({
          slug: "invoices",
          access: {
            read: ({ doc }) => !doc?.isConfidential,
          },
          fields: [
            { name: "title", type: "text" },
            { name: "company", type: "relationship", relationTo: "companies" },
            { name: "isConfidential", type: "boolean" },
          ],
        }),
      ],
      globals: [],
      db,
    });

    const app = await createDyrectedApp(config);

    const res = await app.request("/api/collections/companies/comp-1?depth=1");
    const doc = await res.json();

    expect(res.status).toBe(200);
    expect(doc.invoices).toBeDefined();
    expect(doc.invoices.docs).toHaveLength(1);
    expect(doc.invoices.docs[0].title).toBe("Public Invoice");
  });
});

describe("Population respects a row-level (tenant) read rule", () => {
  async function setup() {
    const db = new InMemoryAdapter();
    db.seed("users", [{ id: "u1", email: "a@acme.test", tenantId: "acme" }]);
    db.seed("secrets", [
      { id: "s-acme", label: "ACME NOTE", tenantId: "acme" },
      { id: "s-globex", label: "GLOBEX PRIVATE", tenantId: "globex" },
    ]);
    db.seed("notes", [
      { id: "n-one", title: "points at globex", tenantId: "acme", secret: "s-globex" },
      { id: "n-own", title: "points at acme", tenantId: "acme", secret: "s-acme" },
      { id: "n-many", title: "points at both", tenantId: "acme", secrets: ["s-acme", "s-globex"] },
    ]);
    const scoped = ({ user }: { user?: { tenantId?: string } }) =>
      user?.tenantId ? { tenantId: { equals: user.tenantId } } : false;

    const app = await createDyrectedApp(
      defineConfig({
        db,
        collections: [
          defineCollection({
            slug: "users",
            auth: true,
            fields: [
              { name: "email", type: "email" },
              { name: "tenantId", type: "text" },
            ],
          }),
          defineCollection({
            slug: "secrets",
            access: { read: scoped as never },
            fields: [
              { name: "label", type: "text" },
              { name: "tenantId", type: "text" },
            ],
          }),
          defineCollection({
            slug: "notes",
            access: { read: scoped as never },
            fields: [
              { name: "title", type: "text" },
              { name: "tenantId", type: "text" },
              { name: "secret", type: "relationship", relationTo: "secrets" },
              { name: "secrets", type: "relationship", relationTo: "secrets", hasMany: true },
            ] as never,
          }),
        ],
        globals: [],
      } as never),
    );
    const token = await signCollectionToken({ sub: "u1", email: "a@acme.test", collection: "users" });
    return { app, headers: { Authorization: `Bearer ${token}` } };
  }

  it("does not populate another tenant's record, even though the note itself is readable", async () => {
    const { app, headers } = await setup();

    const direct = await app.request("/api/collections/secrets/s-globex", { headers });
    expect(direct.status).toBe(403);

    const detail = await (await app.request("/api/collections/notes/n-one?depth=1", { headers })).json();
    expect(detail.secret).toBe("s-globex");
    expect(JSON.stringify(detail)).not.toContain("GLOBEX PRIVATE");

    const list = await (await app.request("/api/collections/notes?depth=1", { headers })).json();
    expect(JSON.stringify(list)).not.toContain("GLOBEX PRIVATE");
  });

  it("still populates the reader's own tenant's record", async () => {
    const { app, headers } = await setup();
    const detail = await (await app.request("/api/collections/notes/n-own?depth=1", { headers })).json();
    expect(detail.secret).toMatchObject({ id: "s-acme", label: "ACME NOTE" });
  });

  it("keeps an unreadable record as its ID in a hasMany list", async () => {
    const { app, headers } = await setup();
    const detail = await (await app.request("/api/collections/notes/n-many?depth=1", { headers })).json();
    expect(detail.secrets).toHaveLength(2);
    expect(detail.secrets[0]).toMatchObject({ id: "s-acme" });
    expect(detail.secrets[1]).toBe("s-globex");
  });

  it("leaves the raw id alone when depth is 0", async () => {
    const { app, headers } = await setup();
    const detail = await (await app.request("/api/collections/notes/n-one?depth=0", { headers })).json();
    expect(detail.secret).toBe("s-globex");
  });
});
