import { imageSize } from "image-size";

/**
 * Reads the pixel size of an uploaded image from its header, without decoding
 * it or needing an `ImageService`.
 *
 * Returns the size as a viewer sees it: for JPEGs whose EXIF orientation turns
 * the picture on its side (phone photos, mostly), width and height are swapped.
 * Returns `undefined` for anything that is not a readable image, so a corrupt
 * or unusual file never blocks an upload.
 */
export function readImageDimensions(
  buffer: Uint8Array,
  mimeType: string,
): { width: number; height: number } | undefined {
  if (!mimeType.startsWith("image/")) return undefined;

  try {
    const { width, height, orientation } = imageSize(buffer);
    if (!width || !height) return undefined;
    // EXIF orientations 5–8 are the quarter-turn ones.
    const turned = orientation !== undefined && orientation >= 5 && orientation <= 8;
    return turned ? { width: height, height: width } : { width, height };
  } catch {
    return undefined;
  }
}
