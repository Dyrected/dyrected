import { describe, expect, it, vi } from "vitest";
import { postCloudSchemaSync, sanitizeSchemaForCloudSync } from "../sync-schema.js";

describe("sanitizeSchemaForCloudSync", () => {
  it("preserves supported declarative hooks and strips function hooks", () => {
    const beforeReadHook = () => ({ status: { equals: "published" } });
    const afterChangeHook = () => undefined;
    const fieldBeforeChangeHook = () => "value";
    const adminOptionsHook = () => [];

    const { payload, warnings } = sanitizeSchemaForCloudSync({
      collections: [
        {
          slug: "posts",
          hooks: {
            beforeRead: [
              "{ status: { equals: 'published' } }",
              beforeReadHook,
            ],
            afterRead: ["{ title: doc.title + '!' }"],
            beforeChange: ["{ slug: data.title }"],
            afterChange: [afterChangeHook],
          },
          fields: [
            {
              name: "status",
              type: "select",
              options: [],
              hooks: {
                beforeChange: ["value", fieldBeforeChangeHook],
                afterRead: [() => "masked"],
              },
              admin: {
                hooks: {
                  onChange: "siblingData.title",
                  options: adminOptionsHook,
                },
              },
            },
          ],
        },
      ],
      globals: [
        {
          slug: "settings",
          hooks: {
            beforeChange: ["{ siteName: 'Cloud' }"],
            afterChange: [afterChangeHook],
          },
          fields: [],
        },
      ],
    });

    expect(payload.collections[0].hooks).toEqual({
      beforeRead: ["{ status: { equals: 'published' } }"],
      afterRead: ["{ title: doc.title + '!' }"],
      beforeChange: ["{ slug: data.title }"],
    });
    expect(payload.collections[0].fields[0].hooks).toEqual({
      beforeChange: ["value"],
    });
    expect(payload.collections[0].fields[0].admin.hooks).toEqual({
      onChange: "siblingData.title",
    });
    expect(payload.globals[0].hooks).toEqual({
      beforeChange: ["{ siteName: 'Cloud' }"],
    });
    expect(warnings).toEqual([
      "collection('posts').hooks.beforeRead[1]",
      "collection('posts').hooks.afterChange[0]",
      "collection('posts').field('status').hooks.beforeChange[1]",
      "collection('posts').field('status').hooks.afterRead[0]",
      "collection('posts').field('status').admin.hooks.options",
      "global('settings').hooks.afterChange[0]",
    ]);
  });

  it("fails sync validation when a declarative hook uses unsupported context", () => {
    expect(() =>
      sanitizeSchemaForCloudSync({
        collections: [
          {
            slug: "posts",
            hooks: {
              beforeRead: ["doc.title"],
            },
            fields: [],
          },
        ],
        globals: [],
      }),
    ).toThrow(/collections\["posts"\]\.hooks\.beforeRead\[0\]/);
  });
});

describe("postCloudSchemaSync", () => {
  it("posts to /cloud/workspaces/projects/:id/schema/sync without falling back on 200", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));

    const res = await postCloudSchemaSync({
      apiUrl: "https://cloud.dyrected.com/",
      projectId: "proj_123",
      apiKey: "key_abc",
      payload: { collections: [] },
      fetchFn: fetchMock as unknown as typeof fetch,
    });

    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(
      "https://cloud.dyrected.com/cloud/workspaces/projects/proj_123/schema/sync",
    );
  });

  it("falls back to /cloud/workspaces/sites/:id/schema/sync on 404", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(new Response(null, { status: 200 }));

    const res = await postCloudSchemaSync({
      apiUrl: "https://cloud.dyrected.com",
      projectId: "proj_123",
      apiKey: "key_abc",
      payload: { collections: [] },
      fetchFn: fetchMock as unknown as typeof fetch,
    });

    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).toBe(
      "https://cloud.dyrected.com/cloud/workspaces/projects/proj_123/schema/sync",
    );
    expect(fetchMock.mock.calls[1][0]).toBe(
      "https://cloud.dyrected.com/cloud/workspaces/sites/proj_123/schema/sync",
    );
  });

  it("does not fall back on non-404 errors", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 401 }));

    const res = await postCloudSchemaSync({
      apiUrl: "https://cloud.dyrected.com",
      projectId: "proj_123",
      apiKey: "key_abc",
      payload: { collections: [] },
      fetchFn: fetchMock as unknown as typeof fetch,
    });

    expect(res.status).toBe(401);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
