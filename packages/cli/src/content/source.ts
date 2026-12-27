/**
 * Where content is read and written. A self-hosted project is read straight from its database, so reading never
 * seeds anything; writes go through the Server API, so hooks and validation run. Dyrected Cloud, or any running
 * server, is reached through its content API as a signed-in admin.
 */
import type { DyrectedConfig } from "@dyrected/core";
import { createServerClient, type UntypedServerSchema } from "@dyrected/core/server";
import { projectHeaders } from "../utils/api-headers.js";
import type { Doc } from "./model.js";

export interface ContentSource {
  /** Shown to the person before anything is written. */
  label: string;
  readGlobal(slug: string): Promise<Doc | null>;
  readAll(slug: string): Promise<Doc[]>;
  writeGlobal(slug: string, data: Doc): Promise<void>;
  create(slug: string, data: Doc): Promise<void>;
  update(slug: string, id: string, data: Doc): Promise<void>;
}

/** The most one page can hold: servers cap `limit` at 100. */
const PAGE_SIZE = 100;

export function databaseSource(config: DyrectedConfig): ContentSource {
  const db = config.db!;
  const server = createServerClient<UntypedServerSchema>(config as never, { allowOverrideAccess: true });
  const trusted = { overrideAccess: true };
  const fieldsOf = (slug: string) => config.collections.find((collection) => collection.slug === slug)?.fields;

  return {
    label: "the database in your config",
    async readGlobal(slug) {
      const data = await db.getGlobal({ slug });
      return data && Object.keys(data).length > 0 ? data : null;
    },
    async readAll(slug) {
      const docs: Doc[] = [];
      for (let page = 1; ; page++) {
        const result = await db.find({ collection: slug, limit: PAGE_SIZE, page, sort: "createdAt", fields: fieldsOf(slug) });
        docs.push(...result.docs);
        if (result.docs.length < PAGE_SIZE) return docs;
      }
    },
    async writeGlobal(slug, data) {
      await server.global(slug).update(data, trusted);
    },
    async create(slug, data) {
      await server.collection(slug).create(data, trusted);
    },
    async update(slug, id, data) {
      await server.collection(slug).update(id, data, trusted);
    },
  };
}

export function apiSource(options: { url: string; token: string; env: NodeJS.ProcessEnv; fetchImpl?: typeof fetch }): ContentSource {
  const base = `${options.url.replace(/\/$/, "")}/api`;
  const headers = { ...projectHeaders(options.env), authorization: `Bearer ${options.token}` };
  const fetchImpl = options.fetchImpl ?? fetch;

  const request = async (path: string, method = "GET", body?: Doc): Promise<any> => {
    const response = await fetchImpl(`${base}${path}`, {
      method,
      headers: body ? { ...headers, "content-type": "application/json" } : headers,
      body: body ? JSON.stringify(body) : undefined,
    });
    const payload = (await response.json().catch(() => null)) as { message?: string } | null;
    if (response.ok) return payload;
    const hint = response.status === 401 || response.status === 403 ? " Set DYRECTED_TOKEN to the sign-in token of an admin who may do this." : "";
    throw new Error(`${method} ${path} answered ${response.status}: ${payload?.message ?? response.statusText}.${hint}`);
  };

  return {
    label: options.url,
    async readGlobal(slug) {
      const data = await request(`/globals/${slug}?depth=0&seed=false`);
      return data && Object.keys(data).length > 0 ? data : null;
    },
    async readAll(slug) {
      const docs: Doc[] = [];
      for (let page = 1; ; page++) {
        // `seed=false`: looking at an empty collection must not fill it from initialData.
        const result = await request(`/collections/${slug}?depth=0&limit=${PAGE_SIZE}&page=${page}&sort=createdAt&seed=false`);
        docs.push(...result.docs);
        const more = result.hasNextPage ?? (result.totalPages ? page < result.totalPages : result.docs.length === PAGE_SIZE);
        if (!more || result.docs.length === 0) return docs;
      }
    },
    async writeGlobal(slug, data) {
      await request(`/globals/${slug}`, "PATCH", data);
    },
    async create(slug, data) {
      await request(`/collections/${slug}`, "POST", data);
    },
    async update(slug, id, data) {
      await request(`/collections/${slug}/${encodeURIComponent(id)}`, "PATCH", data);
    },
  };
}
