/** Which side of an editor a link asks for, from `?view=preview|form`. */
export type EditorView = "preview" | "form"

export function parseEditorView(searchParams: URLSearchParams): EditorView | null {
  const view = searchParams.get("view")
  return view === "preview" || view === "form" ? view : null
}
