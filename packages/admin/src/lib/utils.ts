import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";
import type { ImageTransformOptions } from "@dyrected/core";

/**
 * tailwind-merge only understands Tailwind v4-style prefixed utilities
 * ("dy:h-8"), while the Dyrected build emits dash-prefixed classes ("dy-h-8").
 * Class strings are therefore normalized into colon syntax before conflict
 * resolution and restored afterwards, so overrides passed via `cn` reliably
 * win over component base classes.
 */
const PREFIX = "dy";

const twMerge = extendTailwindMerge({ prefix: PREFIX });

// The prefix goes before the variants in the colon syntax ("dy:sm:max-w-xl"), so `sm:dy-max-w-xl` has to be
// rearranged, not just respelled; otherwise classes with a variant are never seen to conflict.
function toColonSyntax(className: string): string {
  return className.replace(/(^|\s)((?:\S*:)?)(!?)dy-(?=\S)/g, "$1dy:$2$3");
}

/** Where the variants of a class end: after its last colon outside brackets. */
function variantsEnd(token: string): number {
  let depth = 0;
  let end = 0;
  for (let index = 0; index < token.length; index++) {
    if (token[index] === "[" || token[index] === "(") depth++;
    else if (token[index] === "]" || token[index] === ")") depth--;
    else if (token[index] === ":" && depth === 0) end = index + 1;
  }
  return end;
}

function toDashSyntax(className: string): string {
  return className.replace(/(^|\s)dy:(\S+)/g, (_, space: string, token: string) => {
    const end = variantsEnd(token);
    const [, sign, utility] = token.slice(end).match(/^(!?)(.*)$/)!;
    return `${space}${token.slice(0, end)}${sign}dy-${utility}`;
  });
}

/**
 * Merges Tailwind class names, resolving conflicts between the design
 * system's dash-prefixed utilities. Drop-in replacement for `clsx` — later
 * arguments win over earlier conflicting classes.
 */
export function cn(...inputs: ClassValue[]) {
  const raw = clsx(inputs);
  if (!raw.includes(`${PREFIX}-`)) return raw;
  return toDashSyntax(twMerge(toColonSyntax(raw)));
}

/**
 * Resolves a media field value to an absolute URL.
 *
 * Handles three input shapes:
 * - A fully-qualified URL (`https://...`) — returned as-is.
 * - A root-relative path (`/uploads/...`) — origin prepended from `baseUrl`.
 * - A bare filename or storage path (`default/photo.jpg`) — prefixed with `/api/media/`.
 *
 * Bare strings that look like document IDs (no extension, no slash) are returned
 * as an empty string so they are not treated as media assets.
 *
 * @param val - A media field value: a URL string, storage path, or a document object with a `url` or `filename` property.
 * @param baseUrl - The Dyrected backend base URL, used to build the origin for relative paths.
 * @returns A fully-qualified URL string, or `""` if the value cannot be resolved.
 */
export function getMediaUrl(val: string | any, baseUrl: string = "") {
  if (!val) {
    return "";
  }

  // 1. Get the base origin (e.g., "http://localhost:5000" from "http://localhost:5000/api")
  let baseOrigin = "";
  if (baseUrl) {
    if (baseUrl.startsWith("http://") || baseUrl.startsWith("https://")) {
      try {
        baseOrigin = new URL(baseUrl).origin;
      } catch {
        const match = baseUrl.match(/^(https?:\/\/[^\/]+)/);
        baseOrigin = match ? match[1] : baseUrl;
      }
    } else {
      baseOrigin = baseUrl;
    }
  }

  // Helper to ensure base and path are joined correctly
  const prependBase = (urlPath: string) => {
    if (urlPath.startsWith("http://") || urlPath.startsWith("https://")) {
      return urlPath;
    }
    const cleanPath = urlPath.startsWith("/") ? urlPath : "/" + urlPath;
    // For "/uploads/..." we use baseOrigin (which is the root host of the backend)
    if (cleanPath.startsWith("/uploads/")) {
      return `${baseOrigin.endsWith("/") ? baseOrigin.slice(0, -1) : baseOrigin}${cleanPath}`;
    }
    // For other paths, we can use baseUrl as the prefix
    const basePrefix = baseUrl.endsWith("/") ? baseUrl.slice(0, -1) : baseUrl;
    // If the path already has the basePrefix pathname (e.g., "/api/media/...") then we don't duplicate it.
    try {
      const baseObj = new URL(basePrefix);
      const basePathname = baseObj.pathname === "/" ? "" : baseObj.pathname;
      if (basePathname && cleanPath.startsWith(basePathname)) {
        return `${baseObj.origin}${cleanPath}`;
      }
    } catch {
      if (basePrefix && cleanPath.startsWith(basePrefix)) {
        return cleanPath;
      }
    }
    return `${basePrefix}${cleanPath}`;
  };

  // 2. Direct object URL resolution (never reconstruct if url is already provided)
  let targetUrl = "";
  if (typeof val === "object" && val !== null) {
    if (val.url && typeof val.url === "string" && val.url.trim().length > 0) {
      const directUrl = val.url.trim();
      // If it looks like a valid URL or path, just return it as is if it has a host, or if it starts with a known protocol/slash
      if (
        directUrl.startsWith("http://") ||
        directUrl.startsWith("https://") ||
        directUrl.startsWith("/") ||
        directUrl.startsWith("blob:") ||
        directUrl.startsWith("data:")
      ) {
        return directUrl;
      }
      // If the url contains a dot and a slash (like a domain), or doesn't look like an internal relative path, return it
      if (directUrl.includes("/") && directUrl.includes(".")) {
        return directUrl.startsWith("//") ? directUrl : `https://${directUrl}`;
      }
      return prependBase(directUrl);
    }
    targetUrl = val.filename || val.src || "";
  } else {
    targetUrl = String(val).trim();
  }

  if (!targetUrl) {
    return "";
  }

  if (targetUrl.startsWith("http://") || targetUrl.startsWith("https://") || targetUrl.startsWith("/") || targetUrl.startsWith("blob:") || targetUrl.startsWith("data:")) {
    return targetUrl;
  }

  // Bare relationship ids are not media URLs. Only treat strings that look like
  // filenames or storage paths as media assets.
  if (!targetUrl.includes("/") && !/\.[a-z0-9]+($|\?)/i.test(targetUrl)) {
    return "";
  }

  // If it is a filename without a leading slash (like "default/Screenshot.jpg"), prepend "/media/"
  return prependBase(`/api/media/${targetUrl}`);
}

/**
 * Injects dynamic Cloudinary transformation parameters into a Cloudinary asset URL.
 */
export function buildCloudinaryTransformUrl(url: string, options: ImageTransformOptions): string {
  if (!url || !url.includes("res.cloudinary.com") || !url.includes("/image/upload/")) {
    return url;
  }
  const parts: string[] = [];
  if (options.width) parts.push(`w_${options.width}`);
  if (options.height) parts.push(`h_${options.height}`);
  if (options.aspectRatio) parts.push(`ar_${options.aspectRatio}`);
  if (options.crop) {
    const cropVal = options.crop === "cover" ? "fill" : options.crop === "contain" ? "fit" : options.crop;
    parts.push(`c_${cropVal}`);
  } else if (options.width || options.height) {
    parts.push("c_fill");
  }
  if (options.focalPoint && typeof options.focalPoint.x === "number" && typeof options.focalPoint.y === "number") {
    parts.push("g_xy_center");
    const normX = options.focalPoint.x > 1 ? options.focalPoint.x / 100 : options.focalPoint.x;
    const normY = options.focalPoint.y > 1 ? options.focalPoint.y / 100 : options.focalPoint.y;
    parts.push(`x_${Math.round(normX * 100) / 100}`);
    parts.push(`y_${Math.round(normY * 100) / 100}`);
  } else if (options.gravity) {
    const grav = options.gravity === "focal" ? "auto:focal" : options.gravity;
    parts.push(`g_${grav}`);
  }
  if (options.format) parts.push(`f_${options.format}`);
  if (options.quality) parts.push(`q_${options.quality}`);
  if (options.blur) parts.push(`e_blur:${options.blur}`);
  if (options.rotate) parts.push(`a_${options.rotate}`);
  if (options.dpr) parts.push(`dpr_${options.dpr}`);

  if (parts.length === 0) return url;

  const transformString = parts.join(",");
  return url.replace("/image/upload/", `/image/upload/${transformString}/`);
}

/**
 * Returns a media asset URL with dynamic transformations applied on the fly.
 */
export function getTransformedMediaUrl(
  val: any,
  transform?: string | ImageTransformOptions,
  baseUrl?: string
): string {
  if (!val) return "";

  // 1. If transform is a string preset name (e.g. 'thumbnail')
  if (typeof transform === "string") {
    // Check legacy doc.sizes first
    if (typeof val === "object" && val !== null && val.sizes?.[transform]?.url) {
      return val.sizes[transform].url;
    }
    transform = { key: transform };
  }

  const rawUrl = getMediaUrl(val, baseUrl);
  if (!rawUrl) return "";

  const effectiveTransform: ImageTransformOptions = {
    ...(typeof transform === "object" ? transform : {}),
    ...(typeof val === "object" && val?.focalPoint && (!transform || typeof transform !== "object" || !transform.focalPoint)
      ? { focalPoint: val.focalPoint }
      : {}),
  };

  if (!transform && !effectiveTransform.focalPoint) return rawUrl;

  // Cloudinary direct URL transformation
  if (rawUrl.includes("res.cloudinary.com") && rawUrl.includes("/image/upload/")) {
    return buildCloudinaryTransformUrl(rawUrl, effectiveTransform);
  }

  // API endpoint query parameter transformation
  try {
    const parsed = new URL(rawUrl, typeof window !== "undefined" ? window.location.origin : "http://localhost");
    if (effectiveTransform.key) parsed.searchParams.set("key", effectiveTransform.key);
    if (effectiveTransform.width) parsed.searchParams.set("width", String(effectiveTransform.width));
    if (effectiveTransform.height) parsed.searchParams.set("height", String(effectiveTransform.height));
    if (effectiveTransform.crop) parsed.searchParams.set("crop", effectiveTransform.crop);
    if (effectiveTransform.format) parsed.searchParams.set("format", effectiveTransform.format);
    if (effectiveTransform.quality) parsed.searchParams.set("quality", String(effectiveTransform.quality));
    if (effectiveTransform.focalPoint) {
      const normX = effectiveTransform.focalPoint.x > 1 ? effectiveTransform.focalPoint.x / 100 : effectiveTransform.focalPoint.x;
      const normY = effectiveTransform.focalPoint.y > 1 ? effectiveTransform.focalPoint.y / 100 : effectiveTransform.focalPoint.y;
      parsed.searchParams.set("fx", String(Math.round(normX * 100) / 100));
      parsed.searchParams.set("fy", String(Math.round(normY * 100) / 100));
    }

    return rawUrl.startsWith("http") ? parsed.toString() : `${parsed.pathname}${parsed.search}`;
  } catch {
    return rawUrl;
  }
}

/**
 * Strips the directory prefix from a filename / storage path, returning only the last component (the actual filename).
 * E.g., "dyrected_cloud/j95sv/bcuul/WhatsApp Image 2026-06-20 at 12" -> "WhatsApp Image 2026-06-20 at 12"
 */
export function getDisplayFilename(filename?: string): string {
  if (!filename) return "";
  const parts = filename.split("/");
  return parts[parts.length - 1];
}

/**
 * URL of the admin UI's own page, used as the base for links that land on the
 * admin login screen (invites, password resets). Unlike the site URL, this is
 * wherever the admin is actually mounted, so the token is handled by the login page.
 */
export function getAdminActionUrl(): string | undefined {
  if (typeof window === "undefined") return undefined;
  return `${window.location.origin}${window.location.pathname}`;
}

/**
 * Resolves the site URL, overriding it with the current origin during local development on localhost/127.0.0.1.
 */
export function getSiteUrl(configuredSiteUrl?: string): string {
  if (typeof window !== "undefined") {
    // Cloud Dashboard always serves site admin views under "/sites/[siteId]" paths.
    // In this context, we must always use the site's configured domain name.
    const isCloudDashboard = window.location.pathname.startsWith("/sites/");
    if (isCloudDashboard) {
      return configuredSiteUrl || "";
    }

    // In the consumer dashboard (running directly within the client app),
    // the current host URL (window.location.origin) is the correct site URL.
    const isLocal = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
    if (isLocal) {
      return window.location.origin;
    }
  }
  return configuredSiteUrl || (typeof window !== "undefined" ? window.location.origin : "");
}

/**
 * Determines whether a collection or global schema has Detail View enabled.
 *
 * Detail views are opt-in (`false` by default). They are enabled when:
 * - `detail: true` (automatic summary layout)
 * - `detail: [...]` (custom array of display items)
 * - `detail: { ... }` (custom detail layout object)
 */
export function hasDetailView(schema: any): boolean {
  if (!schema || schema.detail === false || schema.detail === undefined || schema.detail === null) {
    return false;
  }
  if (schema.detail === true) {
    return true;
  }
  if (Array.isArray(schema.detail)) {
    return schema.detail.length > 0;
  }
  return typeof schema.detail === "object";
}

