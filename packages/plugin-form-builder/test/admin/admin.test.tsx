// @vitest-environment jsdom
import { cleanup, configure, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

configure({ asyncUtilTimeout: 5000 });

let client: ReturnType<typeof makeClient>;
const notify = { success: vi.fn(), error: vi.fn() };

vi.mock("@dyrected/react", async () => {
  const React = await import("react");
  const h = React.createElement;
  const plain = (tag: string, drop: string[] = []) =>
    React.forwardRef<HTMLElement, Record<string, unknown>>((props, ref) => {
      const rest = Object.fromEntries(Object.entries(props).filter(([key]) => !drop.includes(key)));
      return h(tag, { ...rest, ref });
    });
  type Option = { value: string; label: unknown; disabled?: boolean };
  return {
    useAdminClient: () => client,
    useAdminNotify: () => notify,
    Input: plain("input", ["size"]),
    Textarea: plain("textarea"),
    Label: plain("label"),
    Button: plain("button", ["variant", "size"]),
    Switch: ({ checked, onCheckedChange, ...rest }: { checked: boolean; onCheckedChange: (next: boolean) => void }) =>
      h("button", { type: "button", role: "switch", "aria-checked": checked, onClick: () => onCheckedChange(!checked), ...rest }),
    SelectInput: ({ value, onValueChange, options, ...rest }: { value?: string; onValueChange: (value: string) => void; options: Option[] }) =>
      h(
        "select",
        { value, onChange: (event: { target: { value: string } }) => onValueChange(event.target.value), ...rest },
        options.map((option) => h("option", { key: option.value, value: option.value, disabled: option.disabled }, option.label as string)),
      ),
  };
});

import { FormsCenter } from "../../src/admin/index.js";

type Doc = Record<string, any>;

function makeClient(seed: { forms?: Doc[]; submissions?: Doc[]; captcha?: { provider: string }; uploads?: string } = {}) {
  const forms = [...(seed.forms ?? [])];
  const submissions = [...(seed.submissions ?? [])];
  const schemas = {
    collections: [
      { slug: "form-builder_forms", fields: [] },
      {
        slug: "form-builder_submissions",
        fields: [{ name: "capabilities", defaultValue: { captcha: seed.captcha, uploads: seed.uploads ?? "media" } }],
      },
    ],
  };

  return {
    getSchemas: vi.fn(async () => schemas),
    find: vi.fn(async (slug: string, args: { where?: Record<string, any> } = {}) => {
      if (slug === "form-builder_forms") return { docs: [...forms], total: forms.length };
      let rows = [...submissions];
      if (args.where?.form?.equals) rows = rows.filter((row) => row.form === args.where!.form.equals);
      if (args.where?.status?.equals) rows = rows.filter((row) => row.status === args.where!.status.equals);
      return { docs: rows, total: rows.length };
    }),
    create: vi.fn(async (slug: string, data: Doc) => {
      const doc = { id: `doc-${forms.length + 1}`, slug: data.slug ?? data.name.toLowerCase().replace(/\s+/g, "-"), ...data };
      if (slug === "form-builder_forms") forms.push(doc);
      return doc;
    }),
    update: vi.fn(async (slug: string, id: string, data: Doc) => {
      const list = slug === "form-builder_forms" ? forms : submissions;
      const index = list.findIndex((item) => item.id === id);
      const updated = { ...list[index], ...data };
      if (index >= 0) list[index] = updated;
      return updated;
    }),
    delete: vi.fn(async (slug: string, id: string) => {
      const list = slug === "form-builder_forms" ? forms : submissions;
      const index = list.findIndex((item) => item.id === id);
      if (index >= 0) list.splice(index, 1);
      return { deleted: true };
    }),
  };
}

beforeEach(() => {
  notify.success.mockClear();
  notify.error.mockClear();
  window.history.replaceState(null, "", "/admin/form-builder-center");
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("FormsCenter admin UI", () => {
  it("shows starter templates, exposes captcha under the Form tab, and notifies on save", async () => {
    client = makeClient({ captcha: { provider: "turnstile" } });
    render(<FormsCenter />);

    expect(await screen.findByText("No forms yet")).toBeTruthy();
    const templateBtn = screen.getAllByRole("button", { name: "Use template" })[0]!;
    fireEvent.click(templateBtn);

    expect(screen.getByLabelText("Form name")).toHaveProperty("value", "Contact us");

    fireEvent.click(screen.getByRole("tab", { name: "Form" }));
    expect(screen.getByLabelText("Ask visitors to pass turnstile")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Save form" }));
    await waitFor(() => expect(client.create).toHaveBeenCalledTimes(1));
    expect(client.create.mock.calls[0]![0]).toBe("form-builder_forms");
    expect(notify.success).toHaveBeenCalledWith("Form saved.");
  });

  it("lets editors add, configure, reorder, delete+undo, preview, and validate fields", async () => {
    client = makeClient();
    render(<FormsCenter />);

    await screen.findByText("No forms yet");
    fireEvent.click(screen.getByRole("button", { name: "New form" }));

    fireEvent.click(screen.getByRole("button", { name: "Save form" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/Give this form a name/);

    fireEvent.change(screen.getByLabelText("Form name"), { target: { value: "Intake" } });
    fireEvent.click(screen.getByRole("button", { name: /Email/ }));
    fireEvent.click(screen.getByRole("button", { name: /Dropdown/ }));

    expect(screen.getByLabelText("Question")).toHaveProperty("value", "Topic");
    // Inline question editing stays synced with the inspector Question input.
    fireEvent.change(screen.getByLabelText("Edit question"), { target: { value: "How can we help?" } });
    expect(screen.getByLabelText("Question")).toHaveProperty("value", "How can we help?");

    // Google Forms-style inline choices: Add option button, Enter key, unique auto-slugs, custom values, and removal.
    fireEvent.click(screen.getByRole("button", { name: "Add option" }));
    const choice3 = screen.getByLabelText("Choice 3 label");
    expect(choice3).toBeTruthy();
    fireEvent.change(choice3, { target: { value: "General inquiry" } });
    fireEvent.keyDown(choice3, { key: "Enter" });
    const choice4 = screen.getByLabelText("Choice 4 label");
    fireEvent.change(choice4, { target: { value: "General inquiry" } });

    expect(screen.queryByLabelText("Choice 1 value")).toBeNull();
    fireEvent.click(screen.getByLabelText("Custom stored values"));
    expect(screen.getByLabelText("Choice 3 value")).toHaveProperty("value", "general-inquiry");
    expect(screen.getByLabelText("Choice 4 value")).toHaveProperty("value", "general-inquiry-2");
    fireEvent.change(screen.getByLabelText("Choice 3 value"), { target: { value: "gen" } });
    expect(screen.getByLabelText("Choice 3 value")).toHaveProperty("value", "gen");

    fireEvent.click(screen.getByRole("button", { name: "Remove choice 4" }));
    expect(screen.queryByLabelText("Choice 4 label")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Remove choice 3" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove choice 2" }));
    expect(screen.getByRole("button", { name: "Remove choice 1" })).toHaveProperty("disabled", true);

    fireEvent.click(screen.getByRole("button", { name: /File upload/ }));
    expect(screen.getByLabelText("Accepted file types")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Move Attachment up" }));

    // Delete and undo restores the field cleanly.
    fireEvent.click(screen.getByRole("button", { name: "Delete Attachment" }));
    expect(await screen.findByText(/Removed/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(screen.getByRole("button", { name: "Delete Attachment" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Preview" }));
    expect(screen.getByRole("heading", { name: "Intake" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(await screen.findByText(/Email address is required/i)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Build" }));
    fireEvent.click(screen.getByRole("button", { name: "Save form" }));
    await waitFor(() => expect(client.create).toHaveBeenCalledTimes(1));
  });

  it("duplicates and deletes forms from the list using icon buttons", async () => {
    client = makeClient({
      forms: [
        {
          id: "f1",
          name: "Contact",
          slug: "contact",
          enabled: true,
          fields: [{ name: "email", label: "Email", type: "email", required: true }],
        },
      ],
    });
    render(<FormsCenter />);

    expect(await screen.findByText('<FormBlock formId="contact" />')).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Duplicate Contact" }));
    await waitFor(() => expect(client.create).toHaveBeenCalledTimes(1));

    const contactRow = screen.getByText("contact").closest("tr")!;
    fireEvent.click(within(contactRow).getByRole("button", { name: "Delete Contact" }));
    fireEvent.click(within(contactRow).getByRole("button", { name: "Confirm delete" }));
    await waitFor(() => expect(client.delete).toHaveBeenCalledWith("form-builder_forms", "f1"));
  });

  it("views submissions, updates status, deletes, and exports formula-safe CSV", async () => {
    const createObjectURL = vi.fn((_blob: Blob) => "blob:test-csv");
    const revokeObjectURL = vi.fn();
    let exportedBlob: Blob | undefined;
    Object.defineProperty(URL, "createObjectURL", {
      writable: true,
      value: (blob: Blob) => {
        exportedBlob = blob;
        return createObjectURL(blob);
      },
    });
    Object.defineProperty(URL, "revokeObjectURL", { writable: true, value: revokeObjectURL });
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    client = makeClient({
      forms: [
        {
          id: "f1",
          name: "Contact",
          slug: "contact",
          enabled: true,
          fields: [
            { name: "name", label: "Name", type: "text" },
            { name: "cv", label: "CV", type: "file" },
          ],
        },
      ],
      submissions: [
        {
          id: "s1",
          form: "f1",
          formName: "Contact",
          status: "new",
          createdAt: "2026-12-01T10:00:00.000Z",
          data: { name: "=HYPERLINK(\"http://evil\")", cv: ["media-1"] },
        },
      ],
    });

    render(<FormsCenter />);
    await screen.findByText("Contact");
    fireEvent.click(screen.getByRole("button", { name: "View submissions for Contact" }));

    expect(await screen.findByText("Export CSV")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Export CSV" }));
    await waitFor(() => expect(clickSpy).toHaveBeenCalled());
    const csvText = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsText(exportedBlob!);
    });
    expect(csvText).toContain("'=HYPERLINK");
    expect(csvText).toContain("media-1");

    const row = screen.getByText(/=HYPERLINK/).closest("tr")!;
    fireEvent.click(within(row).getByRole("button", { name: "Mark read" }));
    await waitFor(() => expect(client.update).toHaveBeenCalledWith("form-builder_submissions", "s1", { status: "read" }));

    fireEvent.click(row);
    expect(await screen.findByText("media: media-1")).toBeTruthy();

    fireEvent.click(within(row).getByRole("button", { name: "Delete" }));
    fireEvent.click(within(row).getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(client.delete).toHaveBeenCalledWith("form-builder_submissions", "s1"));
  });
});
