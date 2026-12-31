import { defineEventHandler, getRequestProtocol, getRequestURL, setResponseHeader, setResponseStatus } from "h3";
import { editHintCookieFromQuery } from "@dyrected/sdk/edit-bar";
// @ts-ignore
import { useRuntimeConfig } from "#imports";

/** Sets the editor hint cookie from the server, so Safari keeps it longer than 7 days. It grants no access. */
export default defineEventHandler((event) => {
  const projectId = useRuntimeConfig(event).public.dyrected?.projectId as string | undefined;
  const secure = getRequestProtocol(event) === "https";
  setResponseHeader(event, "Set-Cookie", editHintCookieFromQuery(getRequestURL(event).searchParams, projectId, secure));
  setResponseStatus(event, 204);
  return null;
});
