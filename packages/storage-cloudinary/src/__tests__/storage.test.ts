import { afterEach, describe, it, expect, vi } from "vitest";
import { v2 as cloudinary } from "cloudinary";
import { CloudinaryStorageAdapter } from "../index.js";

describe("CloudinaryStorageAdapter - Dynamic URL Transformations", () => {
  const adapter = new CloudinaryStorageAdapter({
    cloudName: "demo-cloud",
    apiKey: "test-api-key",
    apiSecret: "test-api-secret",
  });

  it("returns base secure URL when no transform is requested", () => {
    const url = adapter.getURL({ filename: "samples/nature.jpg" });
    expect(url).toContain("res.cloudinary.com/demo-cloud/image/upload");
    expect(url).toContain("samples/nature.jpg");
  });

  it("generates dynamic width, height, crop, format, and quality parameters", () => {
    const url = adapter.getURL({
      filename: "samples/nature.jpg",
      transform: {
        width: 800,
        height: 600,
        crop: "fill",
        format: "webp",
        quality: 85,
      },
    });

    expect(url).toContain("c_fill");
    expect(url).toContain("h_600");
    expect(url).toContain("w_800");
    expect(url).toContain("f_webp");
    expect(url).toContain("q_85");
  });

  it("generates focal point coordinates when provided", () => {
    const url = adapter.getURL({
      filename: "samples/portrait.jpg",
      transform: {
        width: 400,
        height: 400,
        focalPoint: { x: 0.65, y: 0.35 },
      },
    });

    expect(url).toContain("g_xy_center");
    expect(url).toContain("x_0.65");
    expect(url).toContain("y_0.35");
  });
});

describe("CloudinaryStorageAdapter - delete", () => {
  const adapter = new CloudinaryStorageAdapter({
    cloudName: "demo-cloud",
    apiKey: "test-api-key",
    apiSecret: "test-api-secret",
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  /** Makes `destroy` succeed only for the given resource type. */
  function destroyOnlyIn(found: string) {
    return vi
      .spyOn(cloudinary.uploader, "destroy")
      .mockImplementation((async (_id: string, options?: any) => ({
        result: options?.resource_type === found ? "ok" : "not found",
      })) as any);
  }

  const typesTried = (destroy: ReturnType<typeof destroyOnlyIn>) =>
    destroy.mock.calls.map((call) => (call[1] as any).resource_type);

  it("deletes a video from the video bucket, not just images", async () => {
    const destroy = destroyOnlyIn("video");
    await adapter.delete({ filename: "clips/intro", mimeType: "video/mp4" });
    expect(typesTried(destroy)).toEqual(["video"]);
  });

  it("deletes a raw file such as a zip", async () => {
    const destroy = destroyOnlyIn("raw");
    await adapter.delete({ filename: "files/archive.zip", mimeType: "application/zip" });
    expect(typesTried(destroy)).toEqual(["raw"]);
  });

  it("falls back through the other types when no MIME type is known", async () => {
    const destroy = destroyOnlyIn("raw");
    await adapter.delete({ filename: "files/mystery" });
    expect(typesTried(destroy)).toEqual(["image", "video", "raw"]);
  });

  it("stops after the first successful delete", async () => {
    const destroy = destroyOnlyIn("image");
    await adapter.delete({ filename: "samples/nature", mimeType: "image/jpeg" });
    expect(typesTried(destroy)).toEqual(["image"]);
  });

  it("treats a file that is already gone as deleted", async () => {
    destroyOnlyIn("nothing");
    await expect(
      adapter.delete({ filename: "gone", mimeType: "image/png" }),
    ).resolves.toBeUndefined();
  });
});
