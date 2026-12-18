import { dyrectedNextCronHandler } from "@dyrected/next/server";
import config from "../../../../dyrected.config";

/**
 * Runs the tasks that are due. Plugins such as notifications send from scheduled tasks, so point a
 * platform cron at this route every minute (Vercel Cron, Netlify, or `curl` in development).
 * Set `CRON_SECRET` in production so only your scheduler can call it.
 */
export const { GET, POST } = dyrectedNextCronHandler(config);
