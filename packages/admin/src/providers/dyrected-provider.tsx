import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSchemasWithSavedOptions } from "../hooks/use-saved-options";
import { createClient, DyrectedClient, DyrectedError } from "@dyrected/sdk";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { findUnusedComponentKeys } from "../lib/unused-components";
import { isDevelopment } from "../lib/env";
import type { AdminSchemas } from "../types/admin-components";
import type { Block, Field } from "@dyrected/core";
import { decodeTokenPayload, getAdminCollectionSlug, normalizeAdminUser, type AdminUser } from "./admin-auth";
import { DyrectedContext, type DyrectedContextType } from "./dyrected-context";
import { clearCachedUserPreferences } from "../hooks/use-preferences";
import { clearEditHint, isEditBarTurnedOff, setEditHint } from "@dyrected/sdk/edit-bar";

function resolveBlock(block: Block, registry: Map<string, Block>): Block {
  return {
    ...block,
    fields: block.fields.map((field) => resolveFieldBlocks(field, registry)),
  };
}

function resolveFieldBlocks(field: Field, registry: Map<string, Block>): Field {
  const next = { ...field };

  if (next.fields) {
    next.fields = next.fields.map((child) =>
      resolveFieldBlocks(child, registry),
    );
  }

  if (next.type === "blocks" && next.blockReferences?.length) {
    next.blocks = next.blockReferences
      .map((slug) => registry.get(slug))
      .filter((block): block is Block => !!block);
    next.blocks = next.blocks.map((block) => resolveBlock(block, registry));
  } else if (next.blocks) {
    next.blocks = next.blocks.map((block) => resolveBlock(block, registry));
  }

  return next;
}

function getDefaultViewColumns(collection: any): string[] {
  const adminDefault = collection.admin?.defaultColumns as string[] | undefined
  if (Array.isArray(adminDefault) && adminDefault.length > 0) {
    return adminDefault
  }
  const displayFields = (collection.fields as Field[]).filter(
    (f) => f.name && f.name !== "password" && !(f as any).admin?.hidden && f.type !== "row" && f.type !== "join",
  )
  return displayFields.slice(0, 5).map((f) => f.name!)
}

function ensureDefaultView(collection: any): any {
  const views = collection.views as unknown[] | undefined
  if (Array.isArray(views) && views.length > 0) return collection
  const columns = getDefaultViewColumns(collection)
  const admin = collection.admin ?? {}
  const defaultView = {
    slug: "list",
    label: collection.labels?.plural || collection.slug,
    layout: "table" as const,
    columns,
    filter: admin.filter,
    sort: admin.sort,
    metrics: admin.metrics,
    groupBy: admin.groupBy,
  }
  return { ...collection, views: [defaultView] }
}

const warnedUnusedComponents = new Set<string>();

function resolveSchemas(schema: AdminSchemas): AdminSchemas {
  const registry = new Map(
    (schema.blocks ?? []).map((block) => [block.slug, block] as const),
  );

  return {
    ...schema,
    collections: schema.collections.map((collection) => {
      const withBlocks: any = {
        ...collection,
        fields: (collection.fields as Field[]).map((field) =>
          resolveFieldBlocks(field, registry),
        ),
      }
      return ensureDefaultView(withBlocks)
    }),
    globals: schema.globals.map((global) => ({
      ...global,
      fields: global.fields.map((field) => resolveFieldBlocks(field, registry)),
    })),
  };
}

export interface DyrectedProviderProps {
  children: React.ReactNode;
  apiKey?: string;
  baseUrl?: string;
  siteId?: string;
  // @internal – not for public docs. Dyrected Cloud passes this to bypass
  // admin-level auth when the user is already authenticated at the cloud level.
  initialToken?: string;
  defaultTechStack?: string;
  components?: DyrectedContextType["components"];
  /**
   * In development, warn once for each registered component key that the
   * schema never references. Set to `false` to silence it, for example when a
   * shared component map serves several admin configs.
   * @default true
   */
  warnUnusedComponents?: boolean;
}

function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  const local = localStorage.getItem("dyrected_token");
  if (local) return local;

  try {
    const match = document.cookie.match(
      /(?:^|;\s*)(?:__dyrected_token|dyrected_token)=([^;]+)/,
    );
    if (match) return decodeURIComponent(match[1]);
  } catch {
    // Ignore cookie read errors
  }

  return null;
}

export function DyrectedProvider({
  children,
  apiKey: initialApiKey,
  baseUrl: initialBaseUrl,
  siteId: initialSiteId,
  initialToken,
  defaultTechStack,
  components,
  warnUnusedComponents = true,
}: DyrectedProviderProps) {
  const [baseUrl, setBaseUrl] = useState<string>(
    () =>
      initialBaseUrl ||
      (typeof window !== "undefined"
        ? localStorage.getItem("dyrected_url")
        : null) ||
      "",
  );
  const [apiKey, setApiKey] = useState<string | undefined>(
    () =>
      initialApiKey ||
      (typeof window !== "undefined"
        ? localStorage.getItem("dyrected_key")
        : null) ||
      undefined,
  );
  const [siteId, setSiteIdState] = useState<string | undefined>(
    () =>
      initialSiteId ||
      (typeof window !== "undefined"
        ? localStorage.getItem("dyrected_site_id")
        : null) ||
      undefined,
  );

  const [tenantId, setTenantIdState] = useState<string | undefined>(
    () =>
      (typeof window !== "undefined"
        ? localStorage.getItem("dyrected_tenant_id")
        : null) || undefined,
  );

  const queryClient = useQueryClient();

  const setTenantId = useCallback(
    (newTenantId: string | undefined) => {
      setTenantIdState(newTenantId);
      if (typeof window !== "undefined") {
        if (newTenantId) {
          localStorage.setItem("dyrected_tenant_id", newTenantId);
        } else {
          localStorage.removeItem("dyrected_tenant_id");
        }
      }
      void queryClient.invalidateQueries();
    },
    [queryClient],
  );

  const setSiteId = useCallback(
    (newSiteId: string | undefined) => {
      setSiteIdState(newSiteId);
      if (typeof window !== "undefined") {
        if (newSiteId) {
          localStorage.setItem("dyrected_site_id", newSiteId);
        } else {
          localStorage.removeItem("dyrected_site_id");
        }
      }
      void queryClient.invalidateQueries();
    },
    [queryClient],
  );
  const [isResolvingStoredSession, setIsResolvingStoredSession] = useState(false);
  const storedToken = useMemo(() => getStoredToken(), []);
  const initialTokenUser = useMemo(
    () => {
      const tok = initialToken || storedToken;
      return tok ? decodeTokenPayload(tok) : null;
    },
    [initialToken, storedToken],
  );
  const [user, setUser] = useState<AdminUser | null>(() => initialTokenUser);
  const [authCollectionSlug, setAuthCollectionSlug] = useState<string | null>(
    () =>
      (typeof window !== "undefined"
        ? localStorage.getItem("dyrected_admin_auth_collection")
        : null) || null,
  );

  const client = useMemo<DyrectedClient | null>(() => {
    if (!baseUrl) return null;
    const instance = createClient({
      baseUrl,
      apiKey: apiKey || undefined,
      siteId: siteId || undefined,
      tenantId: tenantId || undefined,
    });
    const tokenToUse = initialToken || storedToken;
    if (tokenToUse) {
      instance.setToken(tokenToUse);
    }
    return instance;
  }, [apiKey, baseUrl, initialToken, siteId, storedToken, tenantId]);

  const authUserId =
    (user?.id as string | undefined) ??
    (user?.sub as string | undefined) ??
    null;

  const {
    data: fetchedSchemas = null,
    error: schemasError,
  } = useQuery({
    queryKey: ["schemas", baseUrl, apiKey ?? null, siteId ?? null, authUserId],
    queryFn: async () => resolveSchemas(await client!.getSchemas()),
    enabled: !!client,
    // A project with no content yet is being set up somewhere else, so look again on coming back.
    refetchOnWindowFocus: (query) => {
      const data = query.state.data as { collections?: unknown[]; globals?: unknown[] } | undefined;
      return data && !data.collections?.length && !data.globals?.length ? "always" : false;
    },
  });

  const schemas = useSchemasWithSavedOptions(fetchedSchemas, client);

  useEffect(() => {
    if (!isDevelopment() || !warnUnusedComponents) return;
    for (const entry of findUnusedComponentKeys(components, schemas)) {
      if (warnedUnusedComponents.has(entry)) continue;
      warnedUnusedComponents.add(entry);
      const sep = entry.indexOf(":");
      const registry = entry.slice(0, sep);
      const key = entry.slice(sep + 1);
      console.warn(
        `[Dyrected Admin] Component "${key}" is registered in "${registry}" but the schema never references it.`,
      );
    }
  }, [components, schemas, warnUnusedComponents]);

  useEffect(() => {
    if (schemasError) {
      console.error("Failed to fetch schemas:", schemasError);
    }
  }, [schemasError]);

  const {
    data: navigation = null,
    refetch: refetchNavigationQuery,
  } = useQuery({
    queryKey: ["admin-navigation", baseUrl, apiKey ?? null, siteId ?? null, authUserId],
    queryFn: async () => {
      if (!client) return null;
      try {
        return await client.getNavigation();
      } catch (err) {
        console.warn("Failed to fetch admin navigation:", err);
        return null;
      }
    },
    enabled: !!client,
    staleTime: 30_000,
  });

  const {
    data: badges = null,
    refetch: refetchBadgesQuery,
  } = useQuery({
    queryKey: ["admin-navigation-badges", baseUrl, apiKey ?? null, siteId ?? null, authUserId],
    queryFn: async () => {
      if (!client) return null;
      try {
        const res = await client.getNavigationBadges();
        return (res as any)?.badges ?? res;
      } catch (err) {
        console.warn("Failed to fetch navigation badges:", err);
        return null;
      }
    },
    enabled: !!client,
    staleTime: 15_000,
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });

  // An admin on the website's own origin can mark this browser directly. A website on another
  // origin learns it from the fragment on "View site".
  const editBarEnabled = Boolean(schemas?.admin?.editBar?.enabled);
  const editBarMaxAge = schemas?.admin?.editBar?.cookieMaxAgeSeconds;
  useEffect(() => {
    if (!editBarEnabled || !authUserId || isEditBarTurnedOff(siteId)) return;
    setEditHint(siteId, editBarMaxAge);
  }, [editBarEnabled, editBarMaxAge, authUserId, siteId]);

  const refetchNavigation = useCallback(async () => {
    await refetchNavigationQuery();
  }, [refetchNavigationQuery]);

  const refetchBadges = useCallback(async () => {
    await refetchBadgesQuery();
  }, [refetchBadgesQuery]);

  // Apply the cloud-issued token to the SDK client.
  useEffect(() => {
    if (initialToken && client) {
      client.setToken(initialToken);
    }
  }, [initialToken, client]);

  const clearPersistedAuthState = useCallback(
    (nextClient?: DyrectedClient | null) => {
      localStorage.removeItem("dyrected_token");
      localStorage.removeItem("dyrected_admin_auth_collection");
      clearCachedUserPreferences();
      clearEditHint(siteId);
      try {
        document.cookie = "__dyrected_token=; path=/; max-age=0; SameSite=Lax";
        document.cookie = "dyrected_token=; path=/; max-age=0; SameSite=Lax";
      } catch {
        // Ignore cookie write errors
      }
      (nextClient ?? client)?.clearToken();
      setAuthCollectionSlug(null);
      setUser(null);
      void queryClient.invalidateQueries({ queryKey: ["schemas"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-navigation"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-navigation-badges"] });
    },
    [client, queryClient, siteId],
  );

  const shouldClearStoredAuth = useCallback((error: unknown) => {
    return (
      error instanceof DyrectedError &&
      (error.statusCode === 401 || error.statusCode === 404)
    );
  }, []);

  const logoutMutation = useMutation({
    mutationFn: async (collectionSlug: string) => {
      await client!.collection(collectionSlug).logout();
    },
    onSettled: () => {
      clearPersistedAuthState(client);
      queryClient.removeQueries({ queryKey: ["schemas"] });
    },
  });

  const setAuth = useCallback(
    (newUrl: string, newKey: string, newSiteId?: string) => {
      localStorage.setItem("dyrected_url", newUrl);
      localStorage.setItem("dyrected_key", newKey);
      if (newSiteId) localStorage.setItem("dyrected_site_id", newSiteId);
      else localStorage.removeItem("dyrected_site_id");

      setBaseUrl(newUrl);
      setApiKey(newKey);
      setSiteId(newSiteId);
    },
    [setSiteId],
  );

  const setToken = useCallback(
    (token: string, collectionSlug?: string | null) => {
      if (!token) {
        clearPersistedAuthState(client);
        return;
      }

      const resolvedCollectionSlug =
        collectionSlug || authCollectionSlug || getAdminCollectionSlug(schemas);
      localStorage.setItem("dyrected_token", token);
      try {
        document.cookie = `__dyrected_token=${encodeURIComponent(token)}; path=/; max-age=${60 * 60 * 24 * 7}; SameSite=Lax`;
      } catch {
        // Ignore cookie write errors
      }

      const optimisticUser = decodeTokenPayload(token);
      if (optimisticUser) {
        setUser(normalizeAdminUser(optimisticUser, resolvedCollectionSlug));
      }

      if (resolvedCollectionSlug) {
        localStorage.setItem(
          "dyrected_admin_auth_collection",
          resolvedCollectionSlug,
        );
        setAuthCollectionSlug((prev) =>
          prev === resolvedCollectionSlug ? prev : resolvedCollectionSlug,
        );
      }
      if (client) {
        client.setToken(token);
        if (resolvedCollectionSlug) {
          client
            .collection(resolvedCollectionSlug)
            .me()
            .then(
              (nextUser) =>
                setUser(
                  normalizeAdminUser(
                    {
                      ...(optimisticUser || {}),
                      ...(nextUser as Record<string, unknown>),
                    },
                    resolvedCollectionSlug,
                  ),
                ),
              (error) => {
                if (shouldClearStoredAuth(error)) {
                  clearPersistedAuthState(client);
                  return;
                }
                if (!optimisticUser) {
                  setUser(null);
                }
              },
            );
        }
      }
      void queryClient.invalidateQueries({ queryKey: ["schemas"] });
    },
    [authCollectionSlug, clearPersistedAuthState, client, queryClient, schemas, shouldClearStoredAuth],
  );

  const refreshingPromiseRef = React.useRef<Promise<string | null> | null>(null);

  const refreshToken = useCallback(async (): Promise<string | null> => {
    if (refreshingPromiseRef.current) {
      return refreshingPromiseRef.current;
    }
    const token = getStoredToken();
    const resolvedCollectionSlug =
      authCollectionSlug || getAdminCollectionSlug(schemas);
    if (!token || !resolvedCollectionSlug || !client) {
      return null;
    }

    const refreshPromise = (async () => {
      try {
        client.setToken(token);
        const res = await client.collection(resolvedCollectionSlug).refreshToken();
        if (res?.token) {
          setToken(res.token, resolvedCollectionSlug);
          return res.token;
        }
        return null;
      } catch (error) {
        if (shouldClearStoredAuth(error)) {
          clearPersistedAuthState(client);
        }
        return null;
      } finally {
        refreshingPromiseRef.current = null;
      }
    })();

    refreshingPromiseRef.current = refreshPromise;
    return refreshPromise;
  }, [authCollectionSlug, clearPersistedAuthState, client, schemas, setToken, shouldClearStoredAuth]);

  // Proactively refresh tokens before expiration
  useEffect(() => {
    if (initialToken || !client || !user) return;

    const token = getStoredToken();
    if (!token) return;

    const payload = decodeTokenPayload(token);
    const expSeconds = typeof payload?.exp === "number" ? payload.exp : null;
    if (!expSeconds) return;

    const expMs = expSeconds * 1000;
    const now = Date.now();
    const timeUntilExpiry = expMs - now;

    // If expired or expiring in under 5 minutes, refresh right away
    if (timeUntilExpiry <= 5 * 60 * 1000) {
      refreshToken();
      return;
    }

    // Schedule background refresh 5 minutes before expiry
    const refreshDelay = Math.max(1000, timeUntilExpiry - 5 * 60 * 1000);
    const timerId = setTimeout(() => {
      refreshToken();
    }, refreshDelay);

    return () => clearTimeout(timerId);
  }, [client, initialToken, refreshToken, user]);

  // Refresh token when tab regains focus or visibility
  useEffect(() => {
    if (initialToken || !client) return;

    const checkAndRefreshToken = () => {
      if (document.hidden) return;
      const token = getStoredToken();
      if (!token) return;
      const payload = decodeTokenPayload(token);
      const expSeconds = typeof payload?.exp === "number" ? payload.exp : null;
      if (!expSeconds) return;

      const expMs = expSeconds * 1000;
      const timeUntilExpiry = expMs - Date.now();
      if (timeUntilExpiry <= 5 * 60 * 1000) {
        refreshToken();
      }
    };

    document.addEventListener("visibilitychange", checkAndRefreshToken);
    window.addEventListener("focus", checkAndRefreshToken);

    return () => {
      document.removeEventListener("visibilitychange", checkAndRefreshToken);
      window.removeEventListener("focus", checkAndRefreshToken);
    };
  }, [client, initialToken, refreshToken]);

  // Listen for 401 unauthorized events emitted on API failures
  useEffect(() => {
    if (!client) return;

    const handleUnauthorized = (e: Event) => {
      const customEvent = e as CustomEvent<{ path?: string }>;
      const path = customEvent.detail?.path;
      if (
        path?.endsWith("/login") ||
        path?.endsWith("/init") ||
        path?.endsWith("/first-user")
      ) {
        return;
      }

      const token = getStoredToken();
      if (token) {
        refreshToken().then((refreshedToken) => {
          if (!refreshedToken) {
            clearPersistedAuthState(client);
          }
        });
      } else {
        clearPersistedAuthState(client);
      }
    };

    window.addEventListener("dyrected:auth-unauthorized", handleUnauthorized);
    return () => {
      window.removeEventListener("dyrected:auth-unauthorized", handleUnauthorized);
    };
  }, [clearPersistedAuthState, client, refreshToken]);

  useEffect(() => {
    if (initialToken || !client || !schemas) {
      queueMicrotask(() => {
        setIsResolvingStoredSession(false);
      });
      return;
    }
    const token = getStoredToken();
    const resolvedCollectionSlug =
      authCollectionSlug || getAdminCollectionSlug(schemas);

    if (!token || !resolvedCollectionSlug) {
      queueMicrotask(() => {
        setIsResolvingStoredSession(false);
      });
      return;
    }

    let cancelled = false;
    queueMicrotask(() => {
      setIsResolvingStoredSession(true);
    });
    client.setToken(token);
    client
      .collection(resolvedCollectionSlug)
      .me()
      .then(
        (nextUser) => {
          if (cancelled) return;
          const tokenPayload = decodeTokenPayload(token);
          const normalized = normalizeAdminUser(
            {
              ...(tokenPayload || {}),
              ...(nextUser as Record<string, unknown>),
            },
            resolvedCollectionSlug,
          );
          setUser((prev) => {
            if (prev && JSON.stringify(prev) === JSON.stringify(normalized)) {
              return prev;
            }
            return normalized;
          });
        },
        (error) => {
          if (cancelled) return;
          if (shouldClearStoredAuth(error)) {
            clearPersistedAuthState(client);
            return;
          }
          setUser(null);
        },
      )
      .finally(() => {
        if (cancelled) return;
        setIsResolvingStoredSession(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    authCollectionSlug,
    clearPersistedAuthState,
    client,
    initialToken,
    schemas,
    shouldClearStoredAuth,
  ]);

  const logout = useCallback(() => {
    const resolvedCollectionSlug =
      authCollectionSlug || getAdminCollectionSlug(schemas);

    if (!client || !resolvedCollectionSlug) {
      clearPersistedAuthState(client);
      return;
    }

    logoutMutation.mutate(resolvedCollectionSlug, {
      onError: (error) => {
        console.warn("Failed to revoke admin session during logout:", error);
      },
    });
  }, [authCollectionSlug, clearPersistedAuthState, client, logoutMutation, schemas]);

  return (
    <DyrectedContext.Provider
      value={{
        client,
        config: { baseUrl, apiKey, siteId, tenantId, defaultTechStack },
        setAuth,
        setSiteId,
        setTenantId,
        setToken,
        logout,
        isAuthenticated: !!baseUrl && !!apiKey,
        isResolvingStoredSession,
        schemas,
        navigation,
        badges,
        refetchNavigation,
        refetchBadges,
        user,
        initialToken,
        components,
      }}
    >
      {children}
    </DyrectedContext.Provider>
  );
}

