import { useEffect, useMemo, useState } from "react";
import * as React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import * as jsxDevRuntime from "react/jsx-dev-runtime";
import * as ReactDOM from "react-dom";
import * as ReactDOMClient from "react-dom/client";
import type { AdminComponents } from "../types/admin-components";
import { loadRemoteComponents, mergeComponents, RemoteComponentsError } from "../lib/remote-components";

export type RemoteComponentsState =
  | { status: "idle"; components: undefined; error: undefined }
  | { status: "loading"; components: undefined; error: undefined }
  | { status: "ready"; components: AdminComponents; error: undefined }
  | { status: "error"; components: undefined; error: RemoteComponentsError | Error };

/**
 * The admin's own public API is what custom components import hooks from. It is loaded lazily, to avoid a
 * cycle with the entry point, and once: concurrent loads share one import.
 */
let adminApi: Promise<typeof import("../public/index")> | undefined;
const loadAdminApi = () => (adminApi ??= import("../public/index"));

const IDLE: RemoteComponentsState = { status: "idle", components: undefined, error: undefined };

/** One components bundle to load. */
export interface RemoteComponentSource {
  url: string;
  /** Subresource Integrity hash of the bundle. The bundle is not run if it does not match. */
  integrity?: string;
}

/**
 * Loads components bundles once per (url, integrity). Re-renders with the same sources load nothing; new sources
 * load the new bundles, and leaving mid-load discards the stale result rather than applying it.
 *
 * `sources` load in order and are merged so that a later source wins for any key both define, then `url` is
 * merged last. A source that fails to download, fails its integrity check or does not export a registry is skipped
 * and logged, so one broken bundle cannot take the others down. The state is `error` only when every source failed.
 */
export function useRemoteComponents(options: {
  url?: string;
  integrity?: string;
  sources?: readonly RemoteComponentSource[];
  allowInsecure?: boolean;
}): RemoteComponentsState {
  const { url, integrity, sources, allowInsecure } = options;
  // The list is compared by value, so a parent that builds a new array each render does not reload anything.
  const key = JSON.stringify([...(sources ?? []), ...(url ? [{ url, integrity }] : [])]);
  const list = useMemo(() => JSON.parse(key) as RemoteComponentSource[], [key]);
  const [state, setState] = useState<RemoteComponentsState>(list.length ? { status: "loading", components: undefined, error: undefined } : IDLE);

  useEffect(() => {
    if (list.length === 0) {
      setState((previous) => (previous.status === "idle" ? previous : IDLE));
      return;
    }

    const controller = new AbortController();
    setState((previous) => (previous.status === "loading" ? previous : { status: "loading", components: undefined, error: undefined }));

    (async () => {
      const api = await loadAdminApi();
      // The sources may have changed while the admin API was loading; do not start downloads nobody wants.
      if (controller.signal.aborted) return;
      const shared = {
        react: React,
        "react/jsx-runtime": jsxRuntime,
        "react/jsx-dev-runtime": jsxDevRuntime,
        "react-dom": ReactDOM,
        "react-dom/client": ReactDOMClient,
        "@dyrected/admin": api,
      };
      const results = await Promise.allSettled(
        list.map((source) => loadRemoteComponents({ ...source, allowInsecure, signal: controller.signal, shared })),
      );
      if (controller.signal.aborted) return;

      let merged: AdminComponents | undefined;
      const failures: Array<Error> = [];
      results.forEach((result, index) => {
        if (result.status === "fulfilled") {
          merged = mergeComponents(merged, result.value);
        } else if (result.reason?.name !== "AbortError") {
          failures.push(result.reason);
          console.error(`[dyrected] Could not load custom components from ${list[index]!.url}:`, result.reason);
        }
      });

      if (merged || failures.length === 0) setState({ status: "ready", components: merged ?? {}, error: undefined });
      else setState({ status: "error", components: undefined, error: failures[0]! });
    })().catch((error) => {
      if (controller.signal.aborted || error?.name === "AbortError") return;
      console.error("[dyrected] Could not load custom components:", error);
      setState({ status: "error", components: undefined, error });
    });

    return () => controller.abort();
  }, [list, allowInsecure]);

  return state;
}
