import { createEndpointHandler, ENDPOINT_PATH_PREFIX } from './endpoints/pipeline.js';
import { recordPluginInstalls } from "./plugins/installs.js";
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { cors } from 'hono/cors';
import { requestId } from 'hono/request-id';
import type { Level, Logger } from 'pino';
import type { DyrectedConfig } from './types/index.js';
import type { CollectionTokenPayload } from './auth/token.js';
import { registerRoutes } from './router.js';
import { normalizeConfig } from './utils/config.js';
import { optionalAuth } from './middleware/auth.js';
import { createRateLimitMiddleware } from './middleware/rate-limit.js';
import { warnAboutOpenAccess } from './utils/access-audit.js';
import { DuplicateKeyError } from './utils/errors.js';
// Registers the Server API, so plugin tasks can call `ctx.serverClient()` in any app this creates.
import './server-client.js';
import {
  attachRequestMetrics,
  bindObservabilityRuntime,
  buildRequestLogger,
  captureRequestBody,
  createObservabilityRuntime,
  createRequestSpan,
  endRequestSpan,
  getRequestLogger,
  redactHeaders,
  renderPrometheusMetrics,
  shouldSampleRequest,
  type DyrectedObservabilityRuntime,
  type RequestBodyCapture,
  type RequestTraceContext,
} from './observability.js';

export interface DyrectedContext {
  Variables: {
    config: DyrectedConfig;
    logger?: Logger;
    observability?: DyrectedObservabilityRuntime;
    siteId?: string;
    workspaceId?: string;
    requestBodyCapture?: RequestBodyCapture;
    requestTrace?: RequestTraceContext;
    /**
     * The authenticated user set by requireAuth() or optionalAuth() middleware.
     * Hydrated from the full user record (minus password) when a db adapter is
     * configured, so collection fields like `roles` are available; falls back to
     * the token's identity claims otherwise.
     */
    user?: {
      sub: string;
      email?: string;
      collection: string;
      [key: string]: any;
    };
    clientIp?: string;
    authTokenPayload?: CollectionTokenPayload;
  };
}

/**
 * Create the main Dyrected Hono application.
 */
export async function createDyrectedApp(rawConfig: DyrectedConfig | any) {
  const config = normalizeConfig(rawConfig);
  const observability = createObservabilityRuntime(config);
  // Hidden on every path, so a caller with a mistyped endpoint address does not have its secret logged.
  for (const { verify } of config.endpoints ?? []) {
    if (verify !== 'none' && verify.type === 'shared-secret' && verify.header) {
      observability.config.requestLogging.redactHeaders.push(verify.header.toLowerCase());
    }
  }
  bindObservabilityRuntime(config, observability);
  config.logger = observability.logger;
  warnAboutOpenAccess(config);
  const app = new Hono<DyrectedContext>();

  // 0. Sync Database Schema if adapter supports it
  if (config.db?.sync) {
    await config.db.sync(config.collections, config.globals);
  }
  // Remembers what each plugin added, so `dyrected doctor` can find data left by a removed plugin.
  await recordPluginInstalls(config).catch((error) => {
    observability.logger.warn({ err: error }, "Could not record installed plugins.");
  });

  // 1. Standard Middleware
  app.use('*', requestId());
  app.use('*', async (c, next) => {
    c.set('config', config);
    c.set('observability', observability);
    // If an upstream middleware (e.g. cloud app) hasn't already set the siteId,
    // fallback to 'default' for self-hosted/singleton mode.
    if (!c.get('siteId')) {
      c.set('siteId', 'default');
    }
    c.set('logger', buildRequestLogger(observability, c.var, c.get('requestId')));
    await next();
  });
  app.use('*', async (c, next) => {
    const start = Date.now();
    const method = c.req.method;
    const path = c.req.path;
    const requestId = c.get('requestId');
    const observabilityConfig = observability.config;
    const traceSampled = shouldSampleRequest(
      requestId,
      200,
      observabilityConfig.sampling,
      'trace',
    );
    const requestTrace = traceSampled
      ? createRequestSpan(observability, `${method} ${path}`, {
          'http.method': method,
          'http.route': path,
          requestId,
          siteId: c.get('siteId'),
          workspaceId: c.get('workspaceId'),
        })
      : undefined;

    if (requestTrace) {
      c.set('requestTrace', requestTrace);
      c.set('logger', buildRequestLogger(observability, c.var, requestId));
    }

    let bodyCapturePromise: Promise<RequestBodyCapture | undefined> | undefined;
    // An endpoint body can carry the caller's credential under any name, so it is never captured.
    if (observabilityConfig.requestLogging.logBodies && !path.includes(ENDPOINT_PATH_PREFIX)) {
      const bodySampled = shouldSampleRequest(
        requestId,
        200,
        observabilityConfig.sampling,
        'body',
      );
      if (bodySampled) {
        bodyCapturePromise = captureRequestBody(c.req.raw, observabilityConfig);
      }
    }

    let caughtError: unknown;
    try {
      await next();
    } catch (error) {
      caughtError = error;
      throw error;
    } finally {
      const durationMs = Date.now() - start;
      const statusCode = c.res.status || (caughtError ? 500 : 200);
      const sampled = shouldSampleRequest(
        requestId,
        statusCode,
        observabilityConfig.sampling,
        'log',
      );
      const requestLogger = getRequestLogger(c, 'api');
      const requestHeaders = redactHeaders(
        Object.fromEntries(c.req.raw.headers.entries()),
        observabilityConfig,
        path,
      );
      const requestBodyCapture = bodyCapturePromise
        ? await bodyCapturePromise
        : undefined;
      if (requestBodyCapture) {
        c.set('requestBodyCapture', requestBodyCapture);
      }

      attachRequestMetrics(observability, {
        method,
        route: path,
        statusCode,
        durationMs,
      });

      if (observabilityConfig.requestLogging.enabled && sampled) {
        const level: Level =
          statusCode >= 500 ? 'error' : statusCode >= 400 ? 'warn' : 'info';
        requestLogger[level]({
          msg: 'HTTP request completed',
          method,
          path,
          statusCode,
          durationMs,
          requestId,
          siteId: c.get('siteId'),
          workspaceId: c.get('workspaceId'),
          contentType: c.req.header('content-type') ?? undefined,
          contentLength: c.req.header('content-length')
            ? Number(c.req.header('content-length'))
            : undefined,
          sampled,
          headers:
            Object.keys(requestHeaders).length > 0 ? requestHeaders : undefined,
          body: requestBodyCapture?.body,
          bodyCapture:
            requestBodyCapture && requestBodyCapture.body === undefined
              ? {
                  attempted: requestBodyCapture.attempted,
                  contentType: requestBodyCapture.contentType,
                  contentLength: requestBodyCapture.contentLength,
                  truncated: requestBodyCapture.truncated,
                  parseFailed: requestBodyCapture.parseFailed,
                }
              : undefined,
        });
      }

      endRequestSpan(requestTrace, statusCode, caughtError);
    }
  });
  app.use('*', createRateLimitMiddleware(config));
  // Endpoints are for servers: no cookies, no bearer token and no CORS headers. Each endpoint proves who
  // is calling with its own verifier, so these routes sit before the auth and CORS middleware.
  if ((config.endpoints?.length ?? 0) > 0) {
    if (config.db) {
      app.all(`${ENDPOINT_PATH_PREFIX}*`, createEndpointHandler(config));
    } else {
      console.warn(
        '[dyrected] `endpoints` need a database to remember deliveries, so they are not served. Set `db` in dyrected.config.ts.',
      );
    }
  }
  // Resolve bearer token if present so the full user (incl. roles and other collection
  // fields) is available in access functions, CRUD hooks, and audit logging.
  app.use('*', optionalAuth(config));
  // Browsers hide custom response headers from other origins unless they are
  // listed here. These tell a client what the server did with its request
  // (dropped filters, ignored fields, rate-limit state), so a site on another
  // origin must be able to read them.
  const exposeHeaders = [
    'x-dyrected-ignored-fields',
    'x-dyrected-ignored-filters',
    'X-RateLimit-Limit',
    'X-RateLimit-Remaining',
    'X-RateLimit-Reset',
    'Retry-After',
  ];
  app.use(
    '*',
    cors(config.cors ? { origin: config.cors.origins, exposeHeaders } : { exposeHeaders }),
  );

  // 3. Health Check & Debug
  app.get('/health', (c) => c.json({ status: 'ok', version: '0.0.1' }));
  if (
    observability.config.metrics.enabled &&
    observability.config.metrics.exporter === 'prometheus' &&
    observability.prometheusExporter
  ) {
    app.get(observability.config.metrics.path, async (_c) => {
      const metrics = await renderPrometheusMetrics(
        observability.prometheusExporter!,
      );
      return new Response(metrics.body, {
        status: metrics.statusCode,
        headers: metrics.headers,
      });
    });
  }
  app.get('/routes', (c) => {
    const routes = app.routes.map(r => ({ method: r.method, path: r.path }));
    return c.json({ routes });
  });

  // 4. Global Error Handler
  app.onError((err, c) => {
    if (err instanceof HTTPException) {
      return c.json({ error: true, message: err.message }, err.status);
    }
    // User-facing errors thrown from hooks and other server code carry their
    // own HTTP status (see `DyrectedError` in utils/errors.js). Honor it so a
    // `throw new ValidationError(...)` in a beforeChange hook answers 400
    // instead of 500. Anything else stays a 500.
    // A unique-constraint violation answers 409 with the field that collided,
    // so clients can show it next to the input. The adapter's own message names
    // tables and constraints, so it is replaced with one an editor can read.
    if (err instanceof DuplicateKeyError) {
      const field = err.field && !err.field.includes(",") ? err.field : undefined;
      return c.json(
        {
          error: true,
          code: "UNIQUE",
          ...(field ? { field } : {}),
          message: field
            ? `Another document already uses this ${field}. Choose a different value.`
            : "Another document already uses one of these values. Choose a different value.",
        },
        409,
      );
    }
    const statusCode = (err as { statusCode?: unknown }).statusCode;
    const status =
      typeof statusCode === "number" && Number.isInteger(statusCode) && statusCode >= 400 && statusCode <= 599
        ? statusCode
        : 500;
    const logger = getRequestLogger(c, 'core');
    logger.error({
      err,
      msg: 'Uncaught error',
      path: c.req.path,
      method: c.req.method,
    });
    observability.recordUncaughtError({
      path: c.req.path,
      method: c.req.method,
    });
    return c.json({
      error: true,
      message: err.message || 'Internal Server Error',
      stack: process.env.NODE_ENV === 'development' ? err.stack : undefined
    }, status as 400);
  });

  // 5. Dynamic Routing
  registerRoutes(app, config);

  return app;
}
