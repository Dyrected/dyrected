import { render, screen, fireEvent, cleanup } from "@testing-library/react"
import { describe, it, expect, vi, afterEach } from "vitest"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { ImportCsvDialog } from "./view-io-actions"

vi.mock("../../../components/ui/csv-importer", () => ({
  CsvImporter: ({ onBusyChange }: { onBusyChange?: (busy: boolean) => void }) => (
    <button type="button" onClick={() => onBusyChange?.(true)}>Start import</button>
  ),
}))

afterEach(() => cleanup())

function open() {
  const onOpenChange = vi.fn()
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ImportCsvDialog slug="pages" schema={{}} open onOpenChange={onOpenChange} />
    </QueryClientProvider>,
  )
  return onOpenChange
}

describe("ImportCsvDialog", () => {
  it("stays open on an outside click", async () => {
    const onOpenChange = open()
    // Radix starts listening for outside clicks one tick after mounting.
    await new Promise((resolve) => setTimeout(resolve, 0))

    fireEvent.pointerDown(document.body)
    fireEvent.click(document.body)

    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it("closes on Escape until the import has started", () => {
    const onOpenChange = open()

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" })
    expect(onOpenChange).toHaveBeenCalledWith(false)

    onOpenChange.mockClear()
    fireEvent.click(screen.getByRole("button", { name: "Start import" }))
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" })
    expect(onOpenChange).not.toHaveBeenCalled()
  })
})
