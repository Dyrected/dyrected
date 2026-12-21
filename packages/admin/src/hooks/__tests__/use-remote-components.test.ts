import { renderHook, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { useRemoteComponents } from "../use-remote-components"

const loadRemoteComponents = vi.fn()

vi.mock("../../lib/remote-components", async () => {
  const actual = await vi.importActual<typeof import("../../lib/remote-components")>("../../lib/remote-components")
  return { ...actual, loadRemoteComponents: (...args: unknown[]) => loadRemoteComponents(...args) }
})
// The real public entry pulls in the whole admin; the hook only needs to hand it to the bundle.
vi.mock("../../public/index", () => ({ marker: "admin-public-api" }))

beforeEach(() => {
  loadRemoteComponents.mockReset()
})

describe("useRemoteComponents", () => {
  it("stays idle without a url and never loads anything", () => {
    const { result } = renderHook(() => useRemoteComponents({}))
    expect(result.current.status).toBe("idle")
    expect(loadRemoteComponents).not.toHaveBeenCalled()
  })

  it("loads once and exposes the registry", async () => {
    loadRemoteComponents.mockResolvedValue({ fields: { x: () => null } })
    const { result } = renderHook(() => useRemoteComponents({ url: "https://x.test/c.js", integrity: "sha384-abc" }))

    expect(result.current.status).toBe("loading")
    await waitFor(() => expect(result.current.status).toBe("ready"))
    expect(Object.keys(result.current.components!.fields!)).toEqual(["x"])
    expect(loadRemoteComponents).toHaveBeenCalledTimes(1)
  })

  it("hands the bundle this admin's React and public API, and the integrity hash", async () => {
    loadRemoteComponents.mockResolvedValue({})
    renderHook(() => useRemoteComponents({ url: "https://x.test/c.js", integrity: "sha384-abc" }))
    await waitFor(() => expect(loadRemoteComponents).toHaveBeenCalled())

    const options = loadRemoteComponents.mock.calls[0][0]
    expect(options).toMatchObject({ url: "https://x.test/c.js", integrity: "sha384-abc" })
    expect(Object.keys(options.shared).sort()).toEqual(
      ["@dyrected/admin", "react", "react-dom", "react-dom/client", "react/jsx-dev-runtime", "react/jsx-runtime"].sort(),
    )
    expect(options.shared["@dyrected/admin"]).toEqual({ marker: "admin-public-api" })
  })

  it("reports a failure instead of throwing, so the admin can still render", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined)
    loadRemoteComponents.mockRejectedValue(new Error("integrity failed"))
    const { result } = renderHook(() => useRemoteComponents({ url: "https://x.test/c.js" }))

    await waitFor(() => expect(result.current.status).toBe("error"))
    expect(result.current.error?.message).toBe("integrity failed")
    expect(consoleError).toHaveBeenCalled()
    consoleError.mockRestore()
  })

  it("does not reload on re-render, and loads the new bundle when the url changes", async () => {
    loadRemoteComponents.mockResolvedValueOnce({ fields: { a: () => null } }).mockResolvedValueOnce({ fields: { b: () => null } })
    const { result, rerender } = renderHook(({ url }) => useRemoteComponents({ url }), { initialProps: { url: "https://x.test/1.js" } })
    await waitFor(() => expect(result.current.status).toBe("ready"))

    rerender({ url: "https://x.test/1.js" })
    expect(loadRemoteComponents).toHaveBeenCalledTimes(1)

    rerender({ url: "https://x.test/2.js" })
    await waitFor(() => expect(Object.keys(result.current.components?.fields ?? {})).toEqual(["b"]))
    expect(loadRemoteComponents).toHaveBeenCalledTimes(2)
  })

  it("discards a stale result when the url changes mid-load", async () => {
    let resolveOld!: (value: unknown) => void
    loadRemoteComponents.mockImplementation(({ url }: { url: string }) =>
      url.endsWith("old.js") ? new Promise((resolve) => (resolveOld = resolve)) : Promise.resolve({ fields: { fresh: () => null } }),
    )
    const { result, rerender } = renderHook(({ url }) => useRemoteComponents({ url }), { initialProps: { url: "https://x.test/old.js" } })
    await waitFor(() => expect(loadRemoteComponents).toHaveBeenCalledTimes(1))

    rerender({ url: "https://x.test/new.js" })
    await waitFor(() => expect(Object.keys(result.current.components?.fields ?? {})).toEqual(["fresh"]))

    resolveOld({ fields: { stale: () => null } })
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(Object.keys(result.current.components!.fields!)).toEqual(["fresh"])
  })

  it("does not start a download for a url that was replaced before the admin API loaded", async () => {
    loadRemoteComponents.mockResolvedValue({})
    const { rerender } = renderHook(({ url }) => useRemoteComponents({ url }), { initialProps: { url: "https://x.test/1.js" } })
    rerender({ url: "https://x.test/2.js" })
    await waitFor(() => expect(loadRemoteComponents).toHaveBeenCalled())
    await new Promise((resolve) => setTimeout(resolve, 20))

    expect(loadRemoteComponents.mock.calls.map((call) => call[0].url)).toEqual(["https://x.test/2.js"])
  })

  describe("several sources", () => {
    const urls = () => loadRemoteComponents.mock.calls.map((call) => call[0].url)

    it("loads each source, merges them in order, and lets the last win", async () => {
      loadRemoteComponents.mockImplementation(async ({ url }: { url: string }) =>
        url.endsWith("one.js") ? { fields: { shared: "one", onlyOne: "1" } } : { fields: { shared: "two", onlyTwo: "2" } },
      )
      const sources = [{ url: "https://x.test/one.js", integrity: "sha384-1" }, { url: "https://x.test/two.js", integrity: "sha384-2" }]
      const { result } = renderHook(() => useRemoteComponents({ sources }))

      await waitFor(() => expect(result.current.status).toBe("ready"))
      expect(result.current.components!.fields).toEqual({ shared: "two", onlyOne: "1", onlyTwo: "2" })
      expect(loadRemoteComponents.mock.calls.map((call) => call[0].integrity)).toEqual(["sha384-1", "sha384-2"])
    })

    it("merges the single url after the sources, so the project's own bundle wins", async () => {
      loadRemoteComponents.mockImplementation(async ({ url }: { url: string }) => ({ fields: { key: url.includes("own") ? "own" : "plugin" } }))
      const { result } = renderHook(() => useRemoteComponents({ sources: [{ url: "https://x.test/plugin.js" }], url: "https://x.test/own.js" }))

      await waitFor(() => expect(result.current.status).toBe("ready"))
      expect(urls()).toEqual(["https://x.test/plugin.js", "https://x.test/own.js"])
      expect(result.current.components!.fields).toEqual({ key: "own" })
    })

    it("skips a source that fails and still applies the others", async () => {
      const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined)
      loadRemoteComponents.mockImplementation(async ({ url }: { url: string }) => {
        if (url.includes("bad")) throw new Error("integrity failed")
        return { fields: { good: true } }
      })
      const { result } = renderHook(() => useRemoteComponents({ sources: [{ url: "https://x.test/bad.js" }, { url: "https://x.test/good.js" }] }))

      await waitFor(() => expect(result.current.status).toBe("ready"))
      expect(result.current.components!.fields).toEqual({ good: true })
      expect(consoleError).toHaveBeenCalledWith(expect.stringContaining("bad.js"), expect.any(Error))
      consoleError.mockRestore()
    })

    it("reports an error only when every source fails", async () => {
      const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined)
      loadRemoteComponents.mockRejectedValue(new Error("down"))
      const { result } = renderHook(() => useRemoteComponents({ sources: [{ url: "https://x.test/a.js" }, { url: "https://x.test/b.js" }] }))

      await waitFor(() => expect(result.current.status).toBe("error"))
      consoleError.mockRestore()
    })

    it("does not reload when a parent passes an equal list in a new array", async () => {
      loadRemoteComponents.mockResolvedValue({})
      const { result, rerender } = renderHook(() => useRemoteComponents({ sources: [{ url: "https://x.test/a.js", integrity: "sha384-a" }] }))
      await waitFor(() => expect(result.current.status).toBe("ready"))

      rerender()
      rerender()
      expect(loadRemoteComponents).toHaveBeenCalledTimes(1)
    })
  })
})
