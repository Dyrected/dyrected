import { createServerClient } from "@dyrected/core/server";
import config from "../../dyrected.config";

/**
 * Reads and writes content straight from the database, from server code only.
 * This app serves its own Dyrected API, so server components use this instead of
 * sending an HTTP request back to themselves.
 */
export const server = createServerClient(config);
