import { editHintCookieFromQuery } from "@dyrected/sdk/edit-bar";

/**
 * Sets the editor hint cookie from the server, so Safari keeps it longer than 7 days.
 * The cookie only decides whether the "Edit this page" button is shown. It grants no access.
 *
 * @example
 * // app/api/dyrected-edit-hint/route.ts
 * export { POST } from "@dyrected/next/edit-hint";
 */
export function POST(request: Request): Response {
  const projectId = process.env.NEXT_PUBLIC_DYRECTED_PROJECT_ID || process.env.NEXT_PUBLIC_DYRECTED_SITE_ID;
  const secure = (request.headers.get("x-forwarded-proto") ?? new URL(request.url).protocol).startsWith("https");
  const cookie = editHintCookieFromQuery(new URL(request.url).searchParams, projectId, secure);
  return new Response(null, { status: 204, headers: { "Set-Cookie": cookie } });
}
