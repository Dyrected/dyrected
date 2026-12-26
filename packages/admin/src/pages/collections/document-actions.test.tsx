import { cleanup, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { Plus, Trash2 } from "lucide-react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { DocumentActions, type DocumentAction } from "./document-actions"

vi.mock("../../hooks/use-admin-theme", () => ({
  useAdminTheme: () => ({ resolvedTheme: "light", themeClassName: "dy-admin-ui" }),
}))

afterEach(cleanup)

const onDelete = vi.fn()
const actions: DocumentAction[] = [
  { key: "delete", label: "Move to trash", icon: Trash2, destructive: true, onSelect: onDelete },
  { key: "new", label: "New", icon: Plus, onSelect: vi.fn() },
  { key: "preview", label: "Show preview", icon: Plus, placement: "header", onSelect: vi.fn() },
  { key: "pane", label: "Preview pane", icon: Plus, placement: "menu", onSelect: vi.fn() },
]

async function openMenu() {
  const user = userEvent.setup()
  render(<DocumentActions actions={actions} info={{ id: "doc_1" }} />)
  await user.click(screen.getByRole("button", { name: "More actions" }))
  return user
}

describe("DocumentActions", () => {
  it("names every action in the menu and puts the destructive one last", async () => {
    await openMenu()
    const items = within(screen.getByRole("menu")).getAllByRole("menuitem").map((item) => item.textContent)
    expect(items).toEqual(["New", "Preview pane", "Document info", "Move to trash"])
    expect(screen.getByRole("separator")).toBeTruthy()
  })

  it("runs the chosen action", async () => {
    const user = await openMenu()
    await user.click(screen.getByRole("menuitem", { name: "Move to trash" }))
    expect(onDelete).toHaveBeenCalledOnce()
  })

  it("opens the document info from the menu", async () => {
    const user = await openMenu()
    await user.click(screen.getByRole("menuitem", { name: "Document info" }))
    expect(within(screen.getByRole("dialog")).getByText("doc_1")).toBeTruthy()
  })
})
