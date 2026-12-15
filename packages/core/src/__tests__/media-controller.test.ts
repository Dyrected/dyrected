import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { Hono } from "hono";
import { MediaController } from "../controllers/media.controller.js";
import type { DyrectedConfig, StorageAdapter } from "../types/index.js";

describe("MediaController - Dynamic Transforms & DAM Ingestion", () => {
  const mockStorage: StorageAdapter = {
    upload: vi.fn().mockImplementation(async ({ filename, mimeType }) => ({
      filename,
      filesize: 1024,
      mimeType,
      url: `https://cdn.example.com/${filename}`,
      width: 1920,
      height: 1080,
    })),
    delete: vi.fn().mockResolvedValue(undefined),
    getURL: vi.fn().mockImplementation(({ filename, transform }) => {
      if (!transform) return `https://cdn.example.com/${filename}`;
      const params = [];
      if (transform.width) params.push(`w_${transform.width}`);
      if (transform.height) params.push(`h_${transform.height}`);
      if (transform.crop) params.push(`c_${transform.crop}`);
      if (transform.format) params.push(`f_${transform.format}`);
      return `https://cdn.example.com/${params.join(",")}/${filename}`;
    }),
    resolve: vi.fn().mockResolvedValue({
      buffer: new Uint8Array([1, 2, 3, 4]),
      mimeType: "image/png",
    }),
  };

  const mockDb = {
    create: vi.fn().mockImplementation(async ({ collection, data }) => ({
      id: "doc-123",
      ...data,
    })),
    find: vi.fn().mockResolvedValue({
      docs: [],
      total: 0,
      limit: 10,
      page: 1,
      totalPages: 0,
      hasNextPage: false,
      hasPrevPage: false,
    }),
    findOne: vi.fn().mockResolvedValue({
      id: "doc-123",
      filename: "sample.jpg",
      sizes: {},
    }),
    update: vi.fn(),
    delete: vi.fn().mockResolvedValue(true),
    aggregate: vi.fn(),
    getGlobal: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  const createTestApp = (configOverrides: Partial<DyrectedConfig> = {}) => {
    const app = new Hono<any>();
    const config: DyrectedConfig = {
      collections: [{ slug: "media", upload: true, fields: [] }],
      globals: [],
      db: mockDb as any,
      storage: mockStorage,
      media: {
        presets: {
          thumbnail: { width: 150, height: 150, crop: "fill", format: "webp" },
          banner: { width: 1200, height: 400, crop: "fill", format: "webp" },
        },
      },
      ...configOverrides,
    };

    app.use("*", async (c, next) => {
      c.set("config", config);
      await next();
    });

    const controller = new MediaController("media");
    app.post("/api/media", (c) => controller.upload(c as any));
    app.get("/api/media", (c) => controller.find(c as any));
    app.get("/api/media/:filename", (c) => controller.serve(c as any));
    app.delete("/api/media/:id", (c) => controller.delete(c as any));

    return app;
  };

  it("extracts folderId, focalPoint, and computes aspectRatio during upload", async () => {
    const app = createTestApp();
    const formData = new FormData();
    const file = new File([new Uint8Array([1, 2, 3])], "test-image.png", {
      type: "image/png",
    });
    formData.append("file", file);
    formData.append("folderId", "folder-summer-2026");
    formData.append("focalPoint", JSON.stringify({ x: 0.5, y: 0.3 }));
    formData.append("alt", "Summer Campaign Banner");

    const res = await app.request("/api/media", {
      method: "POST",
      body: formData,
    });

    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.folderId).toBe("folder-summer-2026");
    expect(body.focalPoint).toEqual({ x: 0.5, y: 0.3 });
    expect(body.originalFilename).toBe("test-image.png");
    expect(body.alt).toBe("Summer Campaign Banner");
    expect(body.aspectRatio).toBeCloseTo(1920 / 1080);
  });

  it("serves transformed asset with redirect when transform params are passed", async () => {
    const app = createTestApp();
    const res = await app.request("/api/media/sample.jpg?width=400&height=300&crop=fill&format=webp");

    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("https://cdn.example.com/w_400,h_300,c_fill,f_webp/sample.jpg");
  });

  it("resolves named transformation presets via ?key=name", async () => {
    const app = createTestApp();
    const res = await app.request("/api/media/sample.jpg?key=thumbnail");

    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("https://cdn.example.com/w_150,h_150,c_fill,f_webp/sample.jpg");
  });

  describe("media.restrictTransforms", () => {
    const originalEnv = process.env.NODE_ENV;
    afterEach(() => {
      process.env.NODE_ENV = originalEnv;
    });

    const restricted = () =>
      createTestApp({
        media: {
          restrictTransforms: true,
          presets: { thumbnail: { width: 150, height: 150, crop: "fill", format: "webp" } },
        },
      });

    it("in production, serves a registered preset", async () => {
      process.env.NODE_ENV = "production";
      const res = await restricted().request("/api/media/sample.jpg?key=thumbnail");
      expect(res.status).toBe(302);
    });

    it("in production, refuses a custom size or format", async () => {
      process.env.NODE_ENV = "production";
      const res = await restricted().request("/api/media/sample.jpg?width=4000&format=avif");
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.code).toBe("TRANSFORM_NOT_ALLOWED");
      expect(mockStorage.getURL).not.toHaveBeenCalled();
    });

    it("in production, refuses an unknown preset key", async () => {
      process.env.NODE_ENV = "production";
      const res = await restricted().request("/api/media/sample.jpg?key=huge");
      expect(res.status).toBe(400);
      expect((await res.json()).message).toContain("huge");
    });

    it("in production, still serves the original file with no transform", async () => {
      process.env.NODE_ENV = "production";
      const res = await restricted().request("/api/media/sample.jpg");
      expect(res.status).not.toBe(400);
    });

    it("outside production, allows custom transforms so development is unchanged", async () => {
      process.env.NODE_ENV = "development";
      const res = await restricted().request("/api/media/sample.jpg?width=400");
      expect(res.status).toBe(302);
    });

    it("is off by default: production still allows custom transforms", async () => {
      process.env.NODE_ENV = "production";
      const res = await createTestApp().request("/api/media/sample.jpg?width=400");
      expect(res.status).toBe(302);
    });
  });

  it("filters assets by folderId in list queries", async () => {
    const app = createTestApp();
    const res = await app.request("/api/media?folderId=folder-summer-2026");

    expect(res.status).toBe(200);
    expect(mockDb.find).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: "media",
        where: { folderId: "folder-summer-2026" },
      })
    );
  });

  it("replaces existing file in-place and updates document without creating duplicates", async () => {
    mockDb.update.mockResolvedValueOnce({
      id: "doc-123",
      filename: "test-new.png",
      originalFilename: "test-new.png",
      mimeType: "image/png",
    });

    const app = createTestApp();
    const controller = new MediaController("media");
    app.post("/api/media/:id/file", (c) => controller.replace(c as any));

    const formData = new FormData();
    const file = new File([new Uint8Array([9, 8, 7])], "test-new.png", {
      type: "image/png",
    });
    formData.append("file", file);

    const res = await app.request("/api/media/doc-123/file", {
      method: "POST",
      body: formData,
    });

    expect(res.status).toBe(200);
    expect(mockDb.update).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: "media",
        id: "doc-123",
        data: expect.objectContaining({
          originalFilename: "test-new.png",
        }),
      })
    );
    expect(mockDb.create).not.toHaveBeenCalled();
  });

  it("reads width and height from the file when neither storage nor an image service reports them", async () => {
    // Storage such as S3, B2 or local disk returns no dimensions.
    (mockStorage.upload as any).mockImplementationOnce(async ({ filename, mimeType }: any) => ({
      filename,
      filesize: 64,
      mimeType,
      url: `https://cdn.example.com/${filename}`,
    }));

    // PNG signature + IHDR for a 640×480 image.
    const header = Buffer.from(
      "89504e470d0a1a0a0000000d4948445200000280000001e008020000000000000000",
      "hex",
    );
    const formData = new FormData();
    formData.append("file", new File([header], "photo.png", { type: "image/png" }));

    const res = await createTestApp().request("/api/media", {
      method: "POST",
      body: formData,
    });

    expect(res.status).toBe(201);
    expect(mockDb.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          width: 640,
          height: 480,
          aspectRatio: 640 / 480,
        }),
      }),
    );
  });
});
