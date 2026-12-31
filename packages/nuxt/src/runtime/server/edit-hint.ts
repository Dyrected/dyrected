import { defineEventHandler, getRequestProtocol, setResponseHeader, setResponseStatus } from "h3";
import { editHintCookie } from "@dyrected/sdk/edit-bar";
// @ts-ignore
import { useRuntimeConfig } from "#imports";

/** Sets the editor hint cookie from the server, so Safari keeps it longer than 7 days. It grants no access. */
export default defineEventHandler((event) => {
  const projectId = useRuntimeConfig(event).public.dyrected?.projectId as string | undefined;
  const secure = getRequestProtocol(event) === "https";
  setResponseHeader(event, "Set-Cookie", editHintCookie(projectId, undefined, secure));
  setResponseStatus(event, 204);
  return null;
});
