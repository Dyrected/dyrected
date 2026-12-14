import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { Hono } from "hono"
import { createRateLimitMiddleware, resetRateLimitWarnings } from "../middleware/rate-limit.js"
import type { DyrectedConfig } from "../types/index.js"

function appWith(rateLimit: DyrectedConfig["rateLimit"]) {
  const app = new Hono()
  app.use("*", createRateLimitMiddleware({ rateLimit } as DyrectedConfig) as never)
  app.get("/api/ping", (c) => c.json({ ok: true }))
  return app
}

describe("rate limit shared bucket", () => {
  let warn: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    resetRateLimitWarnings()
    warn = vi.spyOn(console, "warn").mockImplementation(() => {})
  })

  afterEach(() => warn.mockRestore())

  it("warns once when forwarding headers are ignored because trustProxy is off", async () => {
    const app = appWith({ max: 100 })
    const headers = { "x-forwarded-for": "203.0.113.7" }

    await app.request("/api/ping", { headers })
    await app.request("/api/ping", { headers })

    expect(warn).toHaveBeenCalledTimes(1)
    expect(String(warn.mock.calls[0][0])).toContain("rateLimit.trustProxy")
  })

  it("stays quiet when trustProxy is set", async () => {
    const app = appWith({ max: 100, trustProxy: true })
    await app.request("/api/ping", { headers: { "x-forwarded-for": "203.0.113.7" } })
    expect(warn).not.toHaveBeenCalled()
  })

  it("stays quiet when there are no forwarding headers (a direct caller)", async () => {
    const app = appWith({ max: 100 })
    await app.request("/api/ping")
    expect(warn).not.toHaveBeenCalled()
  })

  it("stays quiet when the platform sends a direct client IP header", async () => {
    const app = appWith({ max: 100 })
    await app.request("/api/ping", {
      headers: { "cf-connecting-ip": "203.0.113.7", "x-forwarded-for": "203.0.113.7" },
    })
    expect(warn).not.toHaveBeenCalled()
  })

  it("lets a skip callback exempt a trusted server-side caller from the shared bucket", async () => {
    const app = appWith({
      max: 1,
      skip: ({ req }) => req.headers["x-internal-secret"] === "s3cret",
    })

    for (let i = 0; i < 3; i++) {
      const res = await app.request("/api/ping", { headers: { "x-internal-secret": "s3cret" } })
      expect(res.status).toBe(200)
    }

    await app.request("/api/ping")
    expect((await app.request("/api/ping")).status).toBe(429)
  })
})
