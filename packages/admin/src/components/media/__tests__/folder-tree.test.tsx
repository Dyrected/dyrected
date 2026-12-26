import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { FolderTree } from "../folder-tree"

afterEach(cleanup)

describe("FolderTree keyboard use", () => {
  it("does not select the folder when a key is pressed on its actions button", () => {
    const onSelectFolder = vi.fn()
    render(
      <FolderTree
        folders={[{ id: "f1", name: "Bread photos", slug: "bread-photos", parentId: null, path: "bread-photos" }]}
        activeFolderId={null}
        onSelectFolder={onSelectFolder}
        onCreateFolder={vi.fn()}
        onRenameFolder={vi.fn()}
        onDeleteFolder={vi.fn()}
      />,
    )

    fireEvent.keyDown(screen.getByRole("button", { name: "Actions for Bread photos" }), { key: "Enter" })
    expect(onSelectFolder).not.toHaveBeenCalled()

    fireEvent.keyDown(screen.getByText("Bread photos").closest('[role="button"]')!, { key: "Enter" })
    expect(onSelectFolder).toHaveBeenCalledWith("f1")
  })
})
