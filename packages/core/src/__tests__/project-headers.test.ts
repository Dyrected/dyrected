import { describe, it, expect } from "vitest";
import { readProjectIdHeader, readTenantIdHeader } from "../utils/tenant.js";

const req = (headers: Record<string, string>) => ({
  header: (name: string) => headers[name.toLowerCase()],
});

describe("project and tenant headers", () => {
  it("reads the project from X-Project-Id", () => {
    expect(readProjectIdHeader(req({ "x-project-id": "acme" }))).toBe("acme");
  });

  it("accepts X-Site-Id as an alias for the project", () => {
    expect(readProjectIdHeader(req({ "x-site-id": "legacy" }))).toBe("legacy");
  });

  it("prefers X-Project-Id when both are sent", () => {
    expect(readProjectIdHeader(req({ "x-project-id": "new", "x-site-id": "old" }))).toBe("new");
  });

  it("returns undefined when no project header is sent", () => {
    expect(readProjectIdHeader(req({}))).toBeUndefined();
    expect(readProjectIdHeader(undefined)).toBeUndefined();
  });

  it("reads the tenant only from X-Tenant-Id", () => {
    expect(readTenantIdHeader(req({ "x-tenant-id": "globex" }))).toBe("globex");
    expect(readTenantIdHeader(req({ "x-project-id": "acme", "x-site-id": "acme" }))).toBeUndefined();
    expect(readTenantIdHeader(undefined)).toBeUndefined();
  });
});
