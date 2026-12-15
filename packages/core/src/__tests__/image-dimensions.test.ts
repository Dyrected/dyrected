import { describe, expect, it } from "vitest";
import { readImageDimensions } from "../utils/image-dimensions.js";

const hex = (value: string) => Uint8Array.from(Buffer.from(value.replace(/\s+/g, ""), "hex"));
const u16 = (n: number) => n.toString(16).padStart(4, "0");
const u32 = (n: number) => n.toString(16).padStart(8, "0");

/** A PNG header with an IHDR chunk; enough for a size read. */
const png = (width: number, height: number) =>
  hex(`89504e470d0a1a0a 0000000d 49484452 ${u32(width)} ${u32(height)} 08 02 00 00 00 00000000`);

/**
 * A JPEG with an EXIF orientation tag and a baseline frame header.
 * Orientation 6 means "rotate 90°", so a 40×20 frame displays as 20×40.
 */
const jpeg = (width: number, height: number, orientation: number) =>
  hex(`
    ffd8
    ffe1 0022 457869660000
      4d4d002a 00000008
      0001 0112 0003 00000001 ${u16(orientation)}0000 00000000
    ffc0 0011 08 ${u16(height)} ${u16(width)} 03 011100 021100 031100
    ffd9
  `);

describe("readImageDimensions", () => {
  it("reads a PNG", () => {
    expect(readImageDimensions(png(640, 480), "image/png")).toEqual({
      width: 640,
      height: 480,
    });
  });

  it("reads a GIF", () => {
    // "GIF89a" + logical screen width/height (little endian)
    const gif = hex("474946383961 3000 1800 00 00 00");
    expect(readImageDimensions(gif, "image/gif")).toEqual({ width: 48, height: 24 });
  });

  it("reads an SVG's width and height", () => {
    const svg = new TextEncoder().encode(
      '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80"></svg>',
    );
    expect(readImageDimensions(svg, "image/svg+xml")).toEqual({ width: 120, height: 80 });
  });

  it("returns the stored size of an upright JPEG", () => {
    expect(readImageDimensions(jpeg(40, 20, 1), "image/jpeg")).toEqual({
      width: 40,
      height: 20,
    });
  });

  it("swaps width and height for a JPEG that EXIF says is turned on its side", () => {
    expect(readImageDimensions(jpeg(40, 20, 6), "image/jpeg")).toEqual({
      width: 20,
      height: 40,
    });
  });

  it("returns undefined for files that are not images", () => {
    expect(readImageDimensions(png(10, 10), "application/pdf")).toBeUndefined();
    expect(readImageDimensions(new TextEncoder().encode("hello"), "text/plain")).toBeUndefined();
  });

  it("returns undefined, rather than throwing, for corrupt image data", () => {
    expect(readImageDimensions(new Uint8Array([1, 2, 3]), "image/png")).toBeUndefined();
    expect(readImageDimensions(new Uint8Array(), "image/jpeg")).toBeUndefined();
  });
});
