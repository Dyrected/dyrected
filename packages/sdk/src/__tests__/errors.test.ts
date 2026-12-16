import { beforeEach, describe, expect, it, vi } from "vitest";
import { DyrectedClient, DyrectedError } from "../index.js";

describe("DyrectedError from a failed request", () => {
  let client: DyrectedClient;
  const mockFetch = vi.fn();

  beforeEach(() => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    mockFetch.mockReset();
    client = new DyrectedClient({
      baseUrl: "http://api.test",
      fetch: mockFetch as any,
    });
  });

  const respond = (status: number, body: unknown) =>
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status,
      json: () => Promise.resolve(body),
    });

  async function failure(): Promise<DyrectedError> {
    try {
      await client.create("pages", { slug: "home" } as any);
    } catch (error) {
      return error as DyrectedError;
    }
    throw new Error("expected the request to fail");
  }

  it("turns a unique violation into a field-level error and a code", async () => {
    respond(409, {
      error: true,
      code: "UNIQUE",
      field: "slug",
      message: "Another document already uses this slug. Choose a different value.",
    });

    const error = await failure();
    expect(error.statusCode).toBe(409);
    expect(error.code).toBe("UNIQUE");
    expect(error.errors).toEqual([
      {
        field: "slug",
        message: "Another document already uses this slug. Choose a different value.",
      },
    ]);
  });

  it("keeps an errors array the server sends", async () => {
    respond(400, {
      message: "Validation failed",
      errors: [
        { field: "title", message: "Title is required." },
        { message: "Not attached to a field." },
        "ignored",
      ],
    });

    const error = await failure();
    expect(error.errors).toEqual([
      { field: "title", message: "Title is required." },
      { message: "Not attached to a field." },
    ]);
  });

  it("has an empty errors list, and the code, when nothing is field-specific", async () => {
    respond(400, { error: true, code: "INVALID_WHERE", message: 'Cannot filter on "staus".' });

    const error = await failure();
    expect(error.code).toBe("INVALID_WHERE");
    expect(error.errors).toEqual([]);
  });

  it("does not put the code where the field errors belong", async () => {
    respond(403, { error: true, code: "ACCESS_DENIED", message: "Denied" });
    const error = await failure();
    expect(Array.isArray(error.errors)).toBe(true);
    expect(error.errors).toEqual([]);
    expect(error.code).toBe("ACCESS_DENIED");
  });
});
