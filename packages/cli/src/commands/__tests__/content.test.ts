import { describe, expect, it, vi } from "vitest";
import { applyImport, diffContent, exportContent, parseContentFile, planImport } from "../../content/operations.js";
import { apiSource, type ContentSource } from "../../content/source.js";
import { holds } from "../../content/model.js";

const config = {
  globals: [{ slug: "homepage", fields: [], initialData: { headline: "Fresh bread", sections: [{ blockType: "hero", title: "Hi" }] } }],
  collections: [
    { slug: "users", auth: true, fields: [] },
    { slug: "__trash", fields: [] },
    { slug: "posts", initialDataKey: "slug", fields: [], initialData: [{ slug: "hello", title: "Hello" }] },
  ],
} as any;

function memory(globals: Record<string, any>, posts: any[]) {
  const source: ContentSource = {
    label: "memory",
    readGlobal: vi.fn(async (slug) => globals[slug] ?? null),
    readAll: vi.fn(async () => posts),
    writeGlobal: vi.fn(async (slug, data) => void (globals[slug] = { ...globals[slug], ...data })),
    create: vi.fn(async (_slug, data) => void posts.push(data)),
    update: vi.fn(async (_slug, id, data) => void Object.assign(posts.find((post) => post.id === id), data)),
  };
  return source;
}

const stored = () => ({ homepage: { headline: "Bread", sections: [{ id: "b1", blockType: "hero", title: "Hi" }] } });

describe("holds", () => {
  it("ignores ids Dyrected adds to blocks and rows", () => {
    expect(holds([{ id: "1", a: 1 }], [{ a: 1 }])).toBe(true);
    expect(holds([{ a: 1 }, { a: 2 }], [{ a: 1 }])).toBe(false);
  });
});

describe("export", () => {
  it("never includes accounts or system tables", async () => {
    const file = await exportContent(config, memory(stored(), [{ id: "p1" }]));
    expect(Object.keys(file.collections)).toEqual(["posts"]);
    expect(Object.keys(file.globals)).toEqual(["homepage"]);
  });
});

describe("import", () => {
  const file = (globals: object, posts: object[]) => parseContentFile({ version: 1, globals, collections: { posts } });

  it("plans only what differs, never deletes, and keeps a new document's id", async () => {
    const source = memory(stored(), [{ id: "p1", title: "Old" }, { id: "p2", title: "Kept" }]);
    const steps = await planImport(config, source, file({ homepage: { headline: "Bread" } }, [
      { id: "p1", title: "New", updatedAt: "x" },
      { id: "p3", title: "Added" },
    ]));
    expect(steps).toEqual([
      { action: "update", slug: "posts", id: "p1", data: { title: "New" } },
      { action: "create", slug: "posts", data: { id: "p3", title: "Added" } },
    ]);
    await applyImport(source, steps);
    expect(await planImport(config, source, file({}, [{ id: "p1", title: "New" }, { id: "p3", title: "Added" }]))).toEqual([]);
  });

  it("refuses content the config does not have, including accounts", async () => {
    await expect(planImport(config, memory({}, []), parseContentFile({ version: 1, globals: {}, collections: { users: [] } }))).rejects.toThrow("users");
    expect(() => parseContentFile({ globals: {} })).toThrow("dyrected content export");
  });

  it("says which change failed", async () => {
    const source = memory({}, []);
    source.create = async () => Promise.reject(new Error("title is required."));
    await expect(applyImport(source, [{ action: "create", slug: "posts", data: { id: "p9" } }])).rejects.toThrow('create  posts/p9": title is required.');
  });
});

describe("diff", () => {
  it("lists stored values that differ from initialData, in a shape import can read", async () => {
    const result = await diffContent(config, memory(stored(), [{ id: "p1", slug: "hello", title: "Hi there" }]));
    expect(result.differences.map((difference) => difference.path)).toEqual(["homepage.headline", "posts/hello.title"]);
    expect(result.changes.globals).toEqual({ homepage: { headline: "Fresh bread" } });
    expect(result.changes.collections.posts).toEqual([{ id: "p1", title: "Hello" }]);
  });

  it("does not guess which row is which", async () => {
    const unkeyed = { globals: [], collections: [{ slug: "quotes", fields: [], initialData: [{ text: "a" }] }] } as any;
    expect((await diffContent(unkeyed, memory({}, []))).notCompared[0]).toContain("initialDataKey");
  });
});

describe("apiSource", () => {
  it("signs in, names the project and explains a refusal", async () => {
    const fetchImpl = vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify({ message: "Access denied" }), { status: 403 }));
    const source = apiSource({ url: "https://cloud.example.com/", token: "t", env: { DYRECTED_PROJECT_ID: "p1" }, fetchImpl: fetchImpl as any });
    await expect(source.readGlobal("homepage")).rejects.toThrow("DYRECTED_TOKEN");
    expect(fetchImpl.mock.calls[0]![0]).toBe("https://cloud.example.com/api/globals/homepage?depth=0&seed=false");
    expect(fetchImpl.mock.calls[0]![1].headers).toMatchObject({ authorization: "Bearer t", "x-project-id": "p1" });
  });
});

describe("what an import must not erase", () => {
  it("keeps nested fields and row ids when applying the code's values", async () => {
    const nested = {
      globals: [{ slug: "homepage", fields: [], initialData: { hero: { title: "New" }, rows: [{ blockType: "a", title: "New" }] } }],
      collections: [],
    } as any;
    const result = await diffContent(nested, memory({ homepage: { hero: { title: "Old", image: "i1" }, rows: [{ id: "r1", blockType: "a", title: "Old", note: "n" }] } }, []));
    expect(result.changes.globals.homepage).toEqual({ hero: { title: "New", image: "i1" }, rows: [{ id: "r1", blockType: "a", title: "New", note: "n" }] });
  });

  it("sends the whole document to a global that replaces", async () => {
    const replacing = { globals: [{ slug: "homepage", patchMode: "replace", fields: [] }], collections: [] } as any;
    const steps = await planImport(replacing, memory({ homepage: { headline: "Old", image: "i1" } }, []), parseContentFile({ version: 1, globals: { homepage: { headline: "New" } }, collections: {} }));
    expect(steps[0]!.data).toEqual({ headline: "New", image: "i1" });
  });

  it("leaves the server's workflow block alone, and refuses a slug that does not exist", async () => {
    const source = memory({}, [{ id: "p1", title: "A", _workflow: { revision: 2 } }]);
    const file = parseContentFile({ version: 1, globals: {}, collections: { posts: [{ id: "p1", title: "A", _workflow: { revision: 1 } }] } });
    expect(await planImport(config, source, file)).toEqual([]);
    await expect(exportContent(config, source, ["post"])).rejects.toThrow("--only takes: homepage, posts");
  });
});

describe("reading through a server", () => {
  it("reads every page and never seeds", async () => {
    const fetchImpl = vi.fn(async (url: string) => {
      const page = Number(new URL(url).searchParams.get("page"));
      return new Response(JSON.stringify({ docs: [{ id: `p${page}` }], hasNextPage: page < 3 }));
    });
    const source = apiSource({ url: "https://cloud.example.com", token: "t", env: { NEXT_PUBLIC_DYRECTED_PROJECT_ID: "p1" }, fetchImpl: fetchImpl as any });
    expect(await source.readAll("posts")).toHaveLength(3);
    expect(fetchImpl.mock.calls[0]![0]).toContain("limit=100&page=1&sort=createdAt&seed=false");
  });
});
