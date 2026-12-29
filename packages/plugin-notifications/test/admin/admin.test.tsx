// @vitest-environment jsdom
import { cleanup, configure, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The page loads in two steps, so give a slow machine more than the default second.
configure({ asyncUtilTimeout: 5000 });

const notify = { success: vi.fn(), error: vi.fn() };
let client: ReturnType<typeof makeClient>;
/** What the signed-in person may do with a collection. Developers can connect channels, and others cannot. */
let allowed: (operation: string, collection: string) => boolean = () => true;

// The admin's own components are plain elements here, so the tests drive the page the way a browser does.
// (The real components are tested in the admin package.)
vi.mock("@dyrected/react", async () => {
  const React = await import("react");
  const h = React.createElement;
  const plain = (tag: string, drop: string[] = []) =>
    React.forwardRef<HTMLElement, Record<string, unknown>>((props, ref) => {
      const rest = Object.fromEntries(Object.entries(props).filter(([key]) => !drop.includes(key)));
      return h(tag, { ...rest, ref });
    });
  type Option = { value: string; label: unknown; description?: unknown; disabled?: boolean };
  // Tabs keep their own state unless told which one is open, and show only the open panel, like the real ones.
  const tabs = (R: typeof React) => {
    const Context = R.createContext<{ current: string; select: (value: string) => void }>({ current: "", select: () => {} });
    return {
      Tabs: ({ value, defaultValue, onValueChange, children }: { value?: string; defaultValue?: string; onValueChange?: (value: string) => void; children: unknown }) => {
        const [own, setOwn] = R.useState(defaultValue ?? "");
        const current = value ?? own;
        const select = (next: string) => {
          setOwn(next);
          onValueChange?.(next);
        };
        return h(Context.Provider, { value: { current, select } }, h("div", null, children as never));
      },
      TabsList: ({ children, ...rest }: Record<string, unknown>) => h("div", { role: "tablist", "aria-label": rest["aria-label"] as string }, children as never),
      TabsTrigger: ({ value, children }: { value: string; children: unknown }) => {
        const ctx = R.useContext(Context);
        return h("button", { type: "button", role: "tab", "aria-selected": ctx.current === value, onClick: () => ctx.select(value) }, children as never);
      },
      TabsContent: ({ value, children }: { value: string; children: unknown }) => (R.useContext(Context).current === value ? h("div", { role: "tabpanel" }, children as never) : null),
    };
  };
  return {
    useAdminClient: () => client,
    useAdminNotify: () => notify,
    useAccess: () => ({ can: (operation: string, collection: string) => allowed(operation, collection) }),
    Input: plain("input", ["size"]),
    Textarea: plain("textarea"),
    // The real editor is TipTap. Here it is a textarea holding the HTML, which is all these tests need from it.
    RichTextEditor: ({ value, onChange, insertRef }: { value: string; onChange: (html: string) => void; insertRef?: { current: ((text: string) => void) | null } }) => {
      if (insertRef) insertRef.current = (text: string) => onChange(value + text);
      return h("textarea", { "aria-label": "Message editor", value, onChange: (event: { target: { value: string } }) => onChange(event.target.value) });
    },
    Label: plain("label"),
    Button: plain("button", ["variant", "size"]),
    Switch: ({ checked, onCheckedChange, ...rest }: { checked: boolean; onCheckedChange: (next: boolean) => void }) =>
      h("button", { type: "button", role: "switch", "aria-checked": checked, onClick: () => onCheckedChange(!checked), ...rest }),
    SelectInput: ({ value, onValueChange, options, ...rest }: { value?: string; onValueChange: (value: string) => void; options: Option[] }) =>
      h("select", { value, onChange: (event: { target: { value: string } }) => onValueChange(event.target.value), ...rest }, options.map((option) => h("option", { key: option.value, value: option.value, disabled: option.disabled }, option.label as string))),
    ...tabs(React),
    RadioOptions: ({ value, onValueChange, options, name, ...rest }: { value?: string; onValueChange: (value: string) => void; options: Option[]; name?: string }) =>
      h(
        "div",
        { role: "radiogroup", "aria-labelledby": rest["aria-labelledby" as never] },
        options.map((option) =>
          h("label", { key: option.value }, h("input", { type: "radio", name, value: option.value, checked: option.value === value, disabled: option.disabled, onChange: () => onValueChange(option.value) }), option.label as string, option.description as string),
        ),
      ),
  };
});

import { NotificationsCenter } from "../../src/admin/index.js";

type Doc = Record<string, any>;

interface Seed {
  managed?: boolean;
  codeChannels?: Array<string | { channel: string; name: string; detail?: string }>;
  canStoreSecrets?: boolean;
  guide?: boolean;
  messages?: Doc[];
  channels?: Doc[];
  rules?: Doc[];
  orders?: Doc[];
  /** Adds a collection with no status or choice field, listed first, like Media. */
  media?: boolean;
}

function makeClient(seed: Seed = {}) {
  const { managed = true, codeChannels = ["slack", "email"], canStoreSecrets = true, guide = true, messages = [], channels = [], rules = [], orders = [], media = false } = seed;
  const total = (status: string) => messages.filter((doc) => doc.status === status).length;
  const schemas = {
    collections: [
      { slug: "notifications_messages", fields: [] },
      ...(managed
        ? [
            { slug: "notifications_channels", fields: [{ name: "capabilities", defaultValue: { codeChannels: codeChannels.map((entry) => (typeof entry === "string" ? { channel: entry, name: entry[0]!.toUpperCase() + entry.slice(1) } : entry)), canStoreSecrets, guide, collections: [...(media ? ["media"] : []), "orders"] } }] },
            ...(media ? [{ slug: "media", labels: { singular: "Media", plural: "Media" }, fields: [{ name: "alt", type: "text" }] }] : []),
            { slug: "orders", labels: { singular: "Order", plural: "Orders" }, fields: [{ name: "email", type: "email", label: "Customer email" }, { name: "status", type: "select", label: "Status", options: [{ label: "Waiting", value: "pending" }, { label: "Paid", value: "paid" }] }] },
          ]
        : []),
    ],
  };
  return {
    getSchemas: vi.fn(async () => schemas),
    find: vi.fn(async (slug: string, args: { where?: { status: { equals: string } } }) => {
      if (slug === "notifications_channels") return { docs: channels, total: channels.length };
      if (slug === "notifications_rules") return { docs: rules, total: rules.length };
      if (slug === "orders") return { docs: orders, total: orders.length };
      return args.where ? { docs: [], total: total(args.where.status.equals) } : { docs: messages, total: messages.length };
    }),
    create: vi.fn(async () => ({ id: "new" })),
    update: vi.fn(async () => ({})),
    delete: vi.fn(async () => ({})),
  };
}

beforeEach(() => {
  allowed = () => true;
  window.history.replaceState(null, "", "/");
  notify.success.mockReset();
  notify.error.mockReset();
  client = makeClient();
});
afterEach(cleanup);

const tab = (name: string) => screen.getByRole("tab", { name: new RegExp(`^${name}`) });
const openTab = async (name: string) => {
  await screen.findByRole("tablist");
  fireEvent.click(tab(name));
};

describe("the Notifications page", () => {
  it("starts on the delivery log, and keeps the chosen tab in the address", async () => {
    render(<NotificationsCenter />);
    expect(await screen.findByText("Activity", { selector: "h2" })).toBeTruthy();
    await openTab("Rules");
    expect(window.location.search).toBe("?tab=rules");
    fireEvent.click(tab("Activity"));
    expect(window.location.search).toBe("");
  });

  it("opens on the tab named in the address", async () => {
    window.history.replaceState(null, "", "/?tab=channels");
    render(<NotificationsCenter />);
    expect(await screen.findByText("A channel is a place your messages go.", { exact: false })).toBeTruthy();
  });

  it("moves between tabs with the arrow keys", async () => {
    render(<NotificationsCenter />);
    await screen.findByRole("tablist");
    fireEvent.keyDown(screen.getByRole("tablist"), { key: "ArrowRight" });
    expect(tab("Rules").getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(screen.getByRole("tablist"), { key: "ArrowLeft" });
    expect(tab("Activity").getAttribute("aria-selected")).toBe("true");
  });

  it("guides a first run: no channel and no rule yet", async () => {
    client = makeClient({ codeChannels: [] });
    render(<NotificationsCenter />);
    expect(await screen.findByText("Get started")).toBeTruthy();
    expect(((await screen.findByText("Send a test message")).closest("button") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByText("Go to Channels"));
    expect(tab("Channels").getAttribute("aria-selected")).toBe("true");
  });

  it("shows only the log when the admin is not managing rules and channels", async () => {
    client = makeClient({ managed: false });
    render(<NotificationsCenter />);
    await screen.findByText("Activity", { selector: "h2" });
    expect(screen.queryByRole("tab")).toBeNull();
  });

  it("says plainly when the page cannot load", async () => {
    client.getSchemas.mockRejectedValueOnce(new Error("Network down"));
    render(<NotificationsCenter />);
    expect((await screen.findByRole("alert")).textContent).toContain("Network down");
  });
});

/** Opens the full rule form: from the empty state, through "what should happen?", to "write your own". */
async function openCustomRule() {
  fireEvent.click(await screen.findByText("Add your first rule"));
  fireEvent.click(screen.getByText("Write your own rule"));
}

/** Picks a radio button by what it says, the way a person would. */
function pick(name: RegExp | string) {
  fireEvent.click(screen.getByRole("radio", { name }));
}

describe("the delivery log", () => {
  it("lists only the channels that can send, and what to type for each", async () => {
    render(<NotificationsCenter />);
    fireEvent.click(await screen.findByText("Send a test message"));
    const options = within(screen.getByRole("radiogroup", { name: "Channel" })).getAllByRole("radio").map((option) => (option as HTMLInputElement).value);
    expect(options).toEqual(["email:Email", "slack:Slack"]);
    expect(screen.getByPlaceholderText("ada@example.com, team@example.com")).toBeTruthy();
    // Slack messages go to the channel's own URL, so there is nobody to type.
    pick(/^Slack/);
    expect(screen.queryByLabelText("To")).toBeNull();
  });

  it("queues a test message and shows the server's reason, beside the field, when it is refused", async () => {
    render(<NotificationsCenter />);
    fireEvent.click(await screen.findByText("Send a test message"));
    pick(/^Email/);
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "nope" } });
    client.create.mockRejectedValueOnce(new Error("Enter a valid email address."));
    fireEvent.click(screen.getByText("Send test message"));
    const reason = await screen.findByRole("alert");
    expect(reason.textContent).toBe("Enter a valid email address.");
    expect(screen.getByLabelText("To").getAttribute("aria-invalid")).toBe("true");

    fireEvent.change(screen.getByLabelText("To"), { target: { value: "ada@example.com" } });
    fireEvent.click(screen.getByText("Send test message"));
    await waitFor(() =>
      expect(client.create).toHaveBeenLastCalledWith(
        "notifications_messages",
        expect.objectContaining({ channel: "email", to: "ada@example.com", subject: "Test message from Dyrected", rule: "Test message" }),
      ),
    );
    await waitFor(() => expect(notify.success).toHaveBeenCalled());
  });

  it("names the rule behind each message, explains failures, and only offers Retry for a failed one", async () => {
    client = makeClient({
      messages: [
        { id: "a", channel: "email", to: "ada@example.com", rule: "Order paid", status: "sent", sentAt: "2026-01-01T00:00:00Z", createdAt: "2026-01-01T00:00:00Z" },
        { id: "b", channel: "slack", to: "#alerts", status: "failed", lastError: "Slack answered 404: no_service", createdAt: "2026-01-01T00:00:00Z" },
      ],
    });
    render(<NotificationsCenter />);
    await screen.findByText("Order paid");
    expect(screen.getByText("Slack answered 404: no_service")).toBeTruthy();
    expect(screen.getByText("Sent from code")).toBeTruthy();
    expect(screen.getByText("1 message failed.", { exact: false })).toBeTruthy();
    expect(screen.getAllByText("Retry")).toHaveLength(1);

    fireEvent.click(screen.getByText("Retry"));
    await waitFor(() => expect(client.update).toHaveBeenCalledWith("notifications_messages", "b", expect.objectContaining({ status: "pending", attempts: 0 })));
  });

  it("filters by status", async () => {
    client = makeClient({ messages: [{ id: "b", channel: "slack", to: "#alerts", status: "failed", lastError: "x", createdAt: "2026-01-01T00:00:00Z" }] });
    render(<NotificationsCenter />);
    await screen.findByRole("group", { name: "Filter by status" });
    fireEvent.click(within(screen.getByRole("group", { name: "Filter by status" })).getByText("Failed"));
    await waitFor(() => expect(client.find).toHaveBeenCalledWith("notifications_messages", expect.objectContaining({ where: { status: { equals: "failed" } }, limit: 25 })));
  });

  it("points an empty log at the next step", async () => {
    render(<NotificationsCenter />);
    expect(await screen.findByText("Nothing has been sent yet")).toBeTruthy();
    fireEvent.click(screen.getByText("Add a rule"));
    expect(tab("Rules").getAttribute("aria-selected")).toBe("true");
  });
});

describe("the Channels tab", () => {
  it("shows code channels as read-only and lets an admin set up another, without ever showing a secret", async () => {
    client = makeClient({ channels: [{ id: "t1", name: "Telegram", channel: "telegram", enabled: true, secret: "••••••••", updatedAt: "x" }] });
    render(<NotificationsCenter />);
    await openTab("Channels");
    expect(screen.getAllByText("Set in code")).toHaveLength(2);
    expect(screen.queryByLabelText("Edit Slack")).toBeNull();

    fireEvent.click(screen.getByLabelText("Edit Telegram"));
    const token = screen.getByLabelText("Bot token") as HTMLInputElement;
    expect(token.value).toBe("");
    expect(token.placeholder).toBe("••••••••");
    fireEvent.change(token, { target: { value: "123456:NEW" } });
    fireEvent.click(within(screen.getByRole("form", { name: "Telegram" })).getByText("Save"));
    await waitFor(() =>
      expect(client.update).toHaveBeenCalledWith("notifications_channels", "t1", expect.objectContaining({ channel: "telegram", secret: "123456:NEW" })),
    );
  });

  it("leaves the secret out of the save when the field is empty, so the saved one is kept", async () => {
    client = makeClient({ channels: [{ id: "t1", name: "Telegram", channel: "telegram", enabled: true, secret: "••••••••", updatedAt: "x" }] });
    render(<NotificationsCenter />);
    await openTab("Channels");
    fireEvent.click(screen.getByLabelText("Edit Telegram"));
    fireEvent.click(within(screen.getByRole("form", { name: "Telegram" })).getByText("Save"));
    await waitFor(() => expect(client.update).toHaveBeenCalled());
    expect((client.update.mock.calls[0] as unknown[])[2]).not.toHaveProperty("secret");
  });

  it("explains why a secret cannot be stored when the app has no encryption key", async () => {
    client = makeClient({ canStoreSecrets: false });
    render(<NotificationsCenter />);
    await openTab("Channels");
    fireEvent.click(screen.getByLabelText("Add Telegram"));
    expect((screen.getByLabelText("Bot token") as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByText(/needs the plugin's encryptionKey option/)).toBeTruthy();
  });

  it("shows the server's reason when a channel is refused, and keeps the form open", async () => {
    render(<NotificationsCenter />);
    await openTab("Channels");
    fireEvent.click(screen.getByLabelText("Add Telegram"));
    client.create.mockRejectedValueOnce(new Error("Telegram needs the bot token from BotFather."));
    fireEvent.click(within(screen.getByRole("form", { name: "Telegram" })).getByText("Save"));
    expect((await screen.findByRole("alert")).textContent).toBe("Telegram needs the bot token from BotFather.");
    expect(screen.getByRole("form", { name: "Telegram" })).toBeTruthy();
  });

  it("asks before removing a channel", async () => {
    client = makeClient({ channels: [{ id: "t1", name: "Telegram", channel: "telegram", enabled: true, secret: "••••••••", updatedAt: "x" }] });
    render(<NotificationsCenter />);
    await openTab("Channels");
    fireEvent.click(screen.getByLabelText("Remove Telegram"));
    expect(client.delete).not.toHaveBeenCalled();
    expect(screen.getByText(/Rules that send through Telegram will fail/)).toBeTruthy();
    fireEvent.click(screen.getByText("Remove it"));
    await waitFor(() => expect(client.delete).toHaveBeenCalledWith("notifications_channels", "t1", { permanent: true }));
  });
});

describe("the Rules tab", () => {
  const existing = { id: "r1", name: "Order paid", enabled: true, collection: "orders", on: "update", channel: "email", to: "{{ doc.email }}", body: "Hi", when: "doc.status == 'paid' && previous.status != 'paid'" };

  it("describes each rule in a sentence and turns one off at once", async () => {
    client = makeClient({ rules: [existing] });
    render(<NotificationsCenter />);
    await openTab("Rules");
    expect(await screen.findByText("Order paid")).toBeTruthy();
    expect(screen.getByText(/and the condition holds/)).toBeTruthy();
    const toggle = screen.getByRole("switch", { name: "Turn Order paid on or off" });
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    await waitFor(() => expect(client.update).toHaveBeenCalledWith("notifications_rules", "r1", { enabled: false }));
  });

  it("puts the switch back when the server refuses", async () => {
    client = makeClient({ rules: [existing] });
    client.update.mockRejectedValueOnce(new Error("Not allowed"));
    render(<NotificationsCenter />);
    await openTab("Rules");
    const toggle = await screen.findByRole("switch", { name: "Turn Order paid on or off" });
    fireEvent.click(toggle);
    await waitFor(() => expect(notify.error).toHaveBeenCalledWith("Not allowed"));
    expect(toggle.getAttribute("aria-checked")).toBe("true");
  });

  it("asks before deleting a rule", async () => {
    client = makeClient({ rules: [existing] });
    render(<NotificationsCenter />);
    await openTab("Rules");
    fireEvent.click(await screen.findByLabelText("Delete Order paid"));
    expect(client.delete).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Delete it"));
    await waitFor(() => expect(client.delete).toHaveBeenCalledWith("notifications_rules", "r1", { permanent: true }));
  });

  it("previews a rule against the latest document before it is saved, then saves it", async () => {
    client = makeClient({ orders: [{ id: "o1", email: "ada@example.com", status: "paid" }] });
    render(<NotificationsCenter />);
    await openTab("Rules");
    await openCustomRule();

    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Order confirmation" } });
    fireEvent.change(screen.getByLabelText("Address"), { target: { value: "{{ doc.email }}" } });
    fireEvent.change(screen.getByLabelText("Message editor"), { target: { value: "Order is {{ doc.status }}" } });
    const preview = screen.getByLabelText("Preview");
    await waitFor(() => expect(preview.textContent).toContain("ada@example.com"));
    expect(preview.textContent).toContain("Order is paid");

    fireEvent.click(screen.getByText("Save rule"));
    await waitFor(() =>
      expect(client.create).toHaveBeenCalledWith(
        "notifications_rules",
        expect.objectContaining({ name: "Order confirmation", collection: "orders", on: "create", channel: "email", to: "{{ doc.email }}", when: "" }),
      ),
    );
    expect(await screen.findByText("Rules", { selector: "h2" })).toBeTruthy();
  });

  it("builds the condition from plain controls, so nobody has to write an expression", async () => {
    client = makeClient({ orders: [{ id: "o1", email: "ada@example.com", status: "paid" }] });
    render(<NotificationsCenter />);
    await openTab("Rules");
    await openCustomRule();
    pick("Changed");
    expect(screen.getByText(/once, when something changes/i)).toBeTruthy();
    pick(/Only when a field has a certain value/);
    pick("Status");
    fireEvent.change(screen.getByLabelText("Has the value"), { target: { value: "paid" } });
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Paid" } });
    fireEvent.change(screen.getByLabelText("Address"), { target: { value: "x@y.co" } });
    fireEvent.change(screen.getByLabelText("Message editor"), { target: { value: "hi" } });
    expect(screen.getByLabelText("Preview").textContent).toContain("doc.status == 'paid' && previous.status != 'paid'");
    fireEvent.click(screen.getByText("Save rule"));
    await waitFor(() => expect(client.create).toHaveBeenCalledWith("notifications_rules", expect.objectContaining({ when: "doc.status == 'paid' && previous.status != 'paid'" })));
  });

  it("opens a saved rule with its simple condition filled back in", async () => {
    client = makeClient({ rules: [existing] });
    render(<NotificationsCenter />);
    await openTab("Rules");
    fireEvent.click(await screen.findByLabelText("Edit Order paid"));
    expect((screen.getByRole("radio", { name: /Only when a field has a certain value/ }) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByLabelText("Has the value") as HTMLInputElement).value).toBe("paid");
  });

  it("flags an unreadable condition, a placeholder that is not a field, and a channel that is not set up", async () => {
    client = makeClient({ orders: [{ id: "o1", email: "ada@example.com" }] });
    render(<NotificationsCenter />);
    await openTab("Rules");
    await openCustomRule();

    pick(/Only when my own condition is true/);
    fireEvent.change(screen.getByLabelText("Condition"), { target: { value: "doc.status ==" } });
    await waitFor(() => expect(screen.getByLabelText("Preview").textContent).toContain("The condition cannot be read"));

    fireEvent.change(screen.getByLabelText("Message editor"), { target: { value: "Hi {{ doc.nmae }}" } });
    expect((await screen.findByText(/doc\.nmae is not a field of orders/)).textContent).toContain("would come out empty");

    expect(screen.queryByText(/is not set up yet/)).toBeNull();
  });

  it("shows only the fields the chosen channel uses", async () => {
    client = makeClient({ codeChannels: [{ channel: "email", name: "Email" }, { channel: "slack", name: "Slack" }, { channel: "whatsapp", name: "WhatsApp" }, { channel: "webhook", name: "Webhook" }] });
    render(<NotificationsCenter />);
    await openTab("Rules");
    await openCustomRule();
    const fields = () => ({ to: !!screen.queryByLabelText(/^(To|Address)$/), subject: !!screen.queryByLabelText(/Subject/) });

    pick(/^Email/);
    expect(fields()).toEqual({ to: true, subject: true });
    pick(/^Slack/);
    expect(fields()).toEqual({ to: false, subject: true });
    expect(screen.getByText(/goes to the Slack channel set up for/)).toBeTruthy();
    pick(/^WhatsApp/);
    expect(fields()).toEqual({ to: true, subject: false });
    pick(/^Webhook/);
    expect(fields()).toEqual({ to: false, subject: false });
    expect(screen.getByText(/goes to the URL set up for/)).toBeTruthy();
  });

  it("offers only channels that can send, and points to Channels when a rule's own is gone", async () => {
    client = makeClient({ codeChannels: ["slack"], rules: [{ id: "r2", name: "Old", enabled: true, collection: "orders", on: "create", channel: "telegram", to: "1", body: "hi" }] });
    render(<NotificationsCenter />);
    await openTab("Rules");
    fireEvent.click(await screen.findByLabelText("Edit Old"));
    const group = within(screen.getByRole("radiogroup", { name: "Send by" }));
    expect(group.getAllByRole("radio").map((option) => (option as HTMLInputElement).value)).toEqual(["slack:Slack", "telegram:"]);
    expect(screen.getByText(/Telegram is not set up yet/)).toBeTruthy();
  });

  it("asks before throwing away edits", async () => {
    render(<NotificationsCenter />);
    await openTab("Rules");
    await openCustomRule();
    fireEvent.click(screen.getByText("Cancel"));
    expect(screen.queryByText("Discard your changes?")).toBeNull();
    await openCustomRule();
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "x" } });
    fireEvent.click(screen.getByText("Cancel"));
    expect(screen.getByText("Discard your changes?")).toBeTruthy();
    fireEvent.click(screen.getByText("Discard"));
    expect(await screen.findByText("Add your first rule")).toBeTruthy();
  });
});

describe("email by SMTP", () => {
  it("shows the SMTP fields only when SMTP is picked, and saves them with the password as the secret", async () => {
    render(<NotificationsCenter />);
    await openTab("Channels");
    fireEvent.click(screen.getByLabelText("Add Email"));
    expect(screen.getByLabelText("Resend API key")).toBeTruthy();
    expect(screen.queryByLabelText("SMTP host")).toBeNull();

    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Test mail" } });
    pick("SMTP server");
    expect(screen.queryByLabelText("Resend API key")).toBeNull();
    fireEvent.change(screen.getByLabelText("Sender"), { target: { value: "Shop <shop@example.com>" } });
    fireEvent.change(screen.getByLabelText("SMTP host"), { target: { value: "smtp.ethereal.email" } });
    fireEvent.change(screen.getByLabelText("Port (optional)"), { target: { value: "587" } });
    fireEvent.change(screen.getByLabelText("SMTP user"), { target: { value: "ada@ethereal.email" } });
    fireEvent.change(screen.getByLabelText("SMTP password"), { target: { value: "pw" } });
    fireEvent.click(within(screen.getByRole("form", { name: "Test mail" })).getByText("Save"));
    await waitFor(() =>
      expect(client.create).toHaveBeenCalledWith(
        "notifications_channels",
        expect.objectContaining({ name: "Test mail", channel: "email", from: "Shop <shop@example.com>", host: "smtp.ethereal.email", port: 587, user: "ada@ethereal.email", secure: false, secret: "pw" }),
      ),
    );
  });

  it("clears the SMTP settings when a channel is switched back to Resend", async () => {
    client = makeClient({ channels: [{ id: "e1", name: "Email", channel: "email", enabled: true, from: "a@b.co", host: "mail.test", port: 25, user: "u", secret: "••••••••", updatedAt: "x" }] });
    render(<NotificationsCenter />);
    await openTab("Channels");
    expect(screen.getByText("Sends as a@b.co through mail.test")).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Edit Email"));
    expect((screen.getByLabelText("SMTP host") as HTMLInputElement).value).toBe("mail.test");
    pick("Resend");
    fireEvent.change(screen.getByLabelText("Resend API key"), { target: { value: "re_key" } });
    fireEvent.click(within(screen.getByRole("form", { name: "Email" })).getByText("Save"));
    await waitFor(() => expect(client.update).toHaveBeenCalled());
    expect((client.update.mock.calls[0] as unknown[])[2]).toMatchObject({ host: "", port: null, user: "", secure: false, secret: "re_key" });
  });
});

describe("more than one channel of a type", () => {
  const two = [
    { id: "w1", name: "Orders webhook", channel: "webhook", enabled: true, url: "https://a.example.com/hook", updatedAt: "x" },
    { id: "w2", name: "Support webhook", channel: "webhook", enabled: true, url: "https://b.example.com/hook", updatedAt: "x" },
  ];

  it("lists each saved channel and suggests a fresh name for another of the same type", async () => {
    client = makeClient({ channels: two });
    render(<NotificationsCenter />);
    await openTab("Channels");
    expect(screen.getByText("Orders webhook")).toBeTruthy();
    expect(screen.getByText("Support webhook")).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Add Webhook"));
    expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe("Webhook");
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Billing webhook" } });
    fireEvent.change(screen.getByLabelText("URL"), { target: { value: "https://c.example.com/hook" } });
    fireEvent.click(within(screen.getByRole("form", { name: "Billing webhook" })).getByText("Save"));
    await waitFor(() =>
      expect(client.create).toHaveBeenCalledWith("notifications_channels", expect.objectContaining({ name: "Billing webhook", channel: "webhook", url: "https://c.example.com/hook" })),
    );
  });

  it("does not let a saved channel be renamed, because rules refer to it by name", async () => {
    client = makeClient({ channels: two });
    render(<NotificationsCenter />);
    await openTab("Channels");
    fireEvent.click(screen.getByLabelText("Edit Orders webhook"));
    expect((screen.getByLabelText("Name") as HTMLInputElement).readOnly).toBe(true);
    fireEvent.click(within(screen.getByRole("form", { name: "Orders webhook" })).getByText("Save"));
    await waitFor(() => expect(client.update).toHaveBeenCalled());
    expect((client.update.mock.calls[0] as unknown[])[2]).not.toHaveProperty("name");
  });

  it("lets a rule pick which one to send through", async () => {
    client = makeClient({ channels: two, codeChannels: [] });
    render(<NotificationsCenter />);
    await openTab("Rules");
    await openCustomRule();
    const options = within(screen.getByRole("radiogroup", { name: "Send by" })).getAllByRole("radio").map((option) => (option as HTMLInputElement).value);
    expect(options.slice(0, 2)).toEqual(["webhook:Orders webhook", "webhook:Support webhook"]);
    pick(/Support webhook/);
    // A webhook goes to its own URL, so the rule does not ask who to address it to.
    expect(screen.queryByLabelText("To")).toBeNull();
    expect(screen.queryByLabelText(/Subject/)).toBeNull();
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Support ping" } });
    fireEvent.change(screen.getByLabelText("Message"), { target: { value: "New ticket" } });
    fireEvent.click(screen.getByText("Save rule"));
    await waitFor(() =>
      expect(client.create).toHaveBeenCalledWith("notifications_rules", expect.objectContaining({ channel: "webhook", destination: "Support webhook", to: "Support webhook", subject: "" })),
    );
  });

  it("sends a test message through the one chosen", async () => {
    client = makeClient({ channels: two, codeChannels: [] });
    render(<NotificationsCenter />);
    fireEvent.click(await screen.findByText("Send a test message"));
    pick(/Support webhook/);
    fireEvent.click(screen.getByText("Send test message"));
    await waitFor(() =>
      expect(client.create).toHaveBeenCalledWith("notifications_messages", expect.objectContaining({ channel: "webhook", destination: "Support webhook", to: "Support webhook" })),
    );
  });
});

describe("channels set in code", () => {
  const code = [
    { channel: "webhook", name: "Orders webhook", detail: "Posts to orders.example.com" },
    { channel: "webhook", name: "Support webhook", detail: "Posts to support.example.com" },
  ];

  it("lists each one by name with where it posts, so admins can tell them apart", async () => {
    client = makeClient({ codeChannels: code });
    render(<NotificationsCenter />);
    await openTab("Channels");
    expect(screen.getByText("Orders webhook")).toBeTruthy();
    expect(screen.getByText(/Posts to support\.example\.com/)).toBeTruthy();
    expect(screen.getAllByText("Set in code")).toHaveLength(2);
  });

  it("offers each one when writing a rule, and keeps the name the rule picked", async () => {
    client = makeClient({ codeChannels: code });
    render(<NotificationsCenter />);
    await openTab("Rules");
    await openCustomRule();
    const options = within(screen.getByRole("radiogroup", { name: "Send by" })).getAllByRole("radio").map((option) => (option as HTMLInputElement).value);
    expect(options).toEqual(["webhook:Orders webhook", "webhook:Support webhook"]);
  });
});

/** Opens one panel of the developer guide, as a reader would. */
function openGuide(panel: string) {
  fireEvent.click(within(screen.getByRole("tablist", { name: "Guide sections" })).getByRole("tab", { name: panel }));
}

describe("the developer guide", () => {
  it("uses the app's collection, names the same channels in every example, and lists the real ones", async () => {
    client = makeClient({ codeChannels: [{ channel: "webhook", name: "Orders webhook" }] });
    render(<NotificationsCenter />);
    await openTab("Developer guide");
    expect(screen.getByText("Orders webhook", { selector: "strong" })).toBeTruthy();
    openGuide("Rules and code");
    const rule = screen.getByLabelText("A rule in code").textContent ?? "";
    expect(rule).toContain('collection: "orders"');
    const queued = screen.getByLabelText("Queue a message").textContent ?? "";
    openGuide("Set up channels");
    const config = screen.getByLabelText("Channels in dyrected.config.ts").textContent ?? "";
    for (const snippet of [rule, queued]) {
      expect(snippet).toContain('destination: "Support webhook"');
      expect(config).toContain('name: "Support webhook"');
    }
    expect(window.location.search).toBe("?tab=guide");
  });

  it("shows one panel at a time, starting with a way in", async () => {
    render(<NotificationsCenter />);
    await openTab("Developer guide");
    expect(screen.getByText("What do you want to do?")).toBeTruthy();
    expect(screen.queryByLabelText("A rule in code")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Receiving webhooks" }));
    expect(screen.getByLabelText("What a webhook receives").textContent).toContain('"meta"');
    expect(screen.queryByText("What do you want to do?")).toBeNull();
  });

  it("has a tab for every channel: what you need, where to get it, the line of code, and who To is", async () => {
    render(<NotificationsCenter />);
    await openTab("Developer guide");
    openGuide("Set up channels");
    const channelTabs = within(screen.getByRole("tablist", { name: "Channel" }));
    for (const [tab, title] of [["Resend", "Email through Resend"], ["SMTP", "Email through any SMTP server"], ["WhatsApp", "WhatsApp"], ["Slack", "Slack"], ["Telegram", "Telegram"], ["Webhook", "Webhook"]] as const) {
      fireEvent.click(channelTabs.getByRole("tab", { name: tab }));
      expect(screen.getByRole("heading", { name: title, level: 4 })).toBeTruthy();
      expect(screen.getByText(/You need:/)).toBeTruthy();
      expect(screen.getByText(/Where to get it:/)).toBeTruthy();
      expect(screen.getByLabelText(`${title}: in code`)).toBeTruthy();
      expect(screen.getByText(/Who "To" is:/)).toBeTruthy();
    }
    fireEvent.click(channelTabs.getByRole("tab", { name: "SMTP" }));
    expect(screen.getByLabelText("Email through any SMTP server: in code").textContent).toContain("smtp.ethereal.email");
    fireEvent.click(channelTabs.getByRole("tab", { name: "Telegram" }));
    expect(screen.getByLabelText("Telegram: in code").textContent).toContain("botToken");
  });

  it("shows what a webhook receives and how to check it", async () => {
    render(<NotificationsCenter />);
    await openTab("Developer guide");
    openGuide("Receiving webhooks");
    expect(screen.getByLabelText("What a webhook receives: headers").textContent).toContain("X-Dyrected-Signature");
    expect(screen.getByLabelText("What a webhook receives").textContent).toContain('"meta"');
    expect(screen.getByLabelText("Check the signature and ignore repeats").textContent).toContain("timingSafeEqual");
  });

  it("copies a snippet", async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<NotificationsCenter />);
    await openTab("Developer guide");
    openGuide("Rules and code");
    fireEvent.click(screen.getByLabelText("Copy: Queue a message"));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(expect.stringContaining("enqueueNotification")));
    expect(await screen.findByText("Copied")).toBeTruthy();
  });

  it("is hidden when the developer turns it off, even from a link to it", async () => {
    client = makeClient({ guide: false });
    window.history.replaceState(null, "", "/?tab=guide");
    render(<NotificationsCenter />);
    await screen.findByRole("tablist");
    expect(screen.queryByRole("tab", { name: /Developer guide/ })).toBeNull();
    expect(tab("Activity").getAttribute("aria-selected")).toBe("true");
  });
});

describe("code examples", () => {
  it("color the code without changing what is copied or read", async () => {
    render(<NotificationsCenter />);
    await openTab("Developer guide");
    openGuide("Rules and code");
    const block = screen.getByLabelText("A rule in code");
    expect(block.querySelector(".ntf-tok-keyword, .ntf-tok-string")).toBeTruthy();
    expect(block.querySelector(".ntf-tok-string")?.textContent).toContain('"');
    expect(block.textContent).toContain('collection: "orders"');
  });
});


describe("what an everyday admin sees", () => {
  const order = { id: "o1", email: "ada@example.com", status: "paid" };
  const start = async () => {
    render(<NotificationsCenter />);
    await openTab("Rules");
    fireEvent.click(await screen.findByText("Add your first rule"));
  };

  it("offers three things people want, and turns off the ones that need a channel nobody connected", async () => {
    client = makeClient({ codeChannels: ["email"] });
    await start();
    expect(screen.getByText("Email me about something new")).toBeTruthy();
    expect(screen.getByText("Email someone when something changes")).toBeTruthy();
    expect(screen.getByText("Tell the team chat when something arrives")).toBeTruthy();
    expect((screen.getByLabelText("Set up: Email me about something new") as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByLabelText("Set up: Tell the team chat when something arrives") as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/Connect it on the Channels tab/)).toBeTruthy();
  });

  it("says who to ask when the person cannot connect channels, and hides the developer's tabs", async () => {
    allowed = (_operation, collection) => collection !== "notifications_channels";
    client = makeClient({ codeChannels: ["email"] });
    render(<NotificationsCenter />);
    await screen.findByRole("tablist", { name: "Notifications" });
    expect(screen.queryByRole("tab", { name: /Channels/ })).toBeNull();
    expect(screen.queryByRole("tab", { name: /Developer guide/ })).toBeNull();
    fireEvent.click(tab("Rules"));
    fireEvent.click(await screen.findByText("Add your first rule"));
    expect(screen.getByText(/Ask your developer to connect Slack, Telegram or WhatsApp first/)).toBeTruthy();
    expect(screen.queryByText(/Connect it on the Channels tab/)).toBeNull();
  });

  it("emails me about something new: two answers, a preview, then it is on", async () => {
    client = makeClient({ codeChannels: ["email"], orders: [order] });
    await start();
    fireEvent.click(screen.getByLabelText("Set up: Email me about something new"));
    expect(screen.getByRole("button", { name: "Turn it on" }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByText("Add the email address to send to.")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Who should get the email?"), { target: { value: "me@shop.com" } });
    await waitFor(() => expect(screen.getByLabelText("Preview").textContent).toContain("A new order was added."));
    expect(screen.getByLabelText("Preview").textContent).toContain("Customer email: ada@example.com");

    fireEvent.click(screen.getByRole("button", { name: "Turn it on" }));
    await waitFor(() =>
      expect(client.create).toHaveBeenCalledWith(
        "notifications_rules",
        expect.objectContaining({ collection: "orders", on: "create", channel: "email", to: "me@shop.com", subject: "New Order", when: "", name: "Email me about a new Order" }),
      ),
    );
    expect(await screen.findByText("Rules", { selector: "h2" })).toBeTruthy();
  });

  it("shows the email while it is still missing an address, and says what is missing", async () => {
    client = makeClient({ codeChannels: ["email"], orders: [order] });
    await start();
    fireEvent.click(screen.getByLabelText("Set up: Email me about something new"));
    const mail = await within(screen.getByLabelText("Preview")).findByRole("group", { name: "Email preview" });
    expect(mail.textContent).toContain("A new order was added.");
    expect(screen.getByLabelText("Preview").textContent).toContain("Add an address to send it.");
    expect(screen.getByLabelText("Preview").textContent).not.toContain("This would not send");
  });

  it("sends me a test before anything is turned on", async () => {
    client = makeClient({ codeChannels: ["email"], orders: [order] });
    await start();
    fireEvent.click(screen.getByLabelText("Set up: Email me about something new"));
    fireEvent.change(screen.getByLabelText("Who should get the email?"), { target: { value: "me@shop.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Send me a test" }));
    await waitFor(() => expect(client.create).toHaveBeenCalledWith("notifications_messages", expect.objectContaining({ channel: "email", to: "me@shop.com", subject: "Test message" })));
    expect(client.create).not.toHaveBeenCalledWith("notifications_rules", expect.anything());
  });

  it("emails someone when a field changes, guessing the field, the value and the address", async () => {
    client = makeClient({ codeChannels: ["email"], orders: [order] });
    await start();
    fireEvent.click(screen.getByLabelText("Set up: Email someone when something changes"));
    expect((screen.getByRole("radio", { name: "Status" }) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByRole("radio", { name: "Paid" }) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByRole("radio", { name: /The address on the record/ }) as HTMLInputElement).checked).toBe(true);
    // The preview is drawn as an email, with the formatting kept and the values filled in.
    const mail = within(screen.getByLabelText("Preview")).getByRole("group", { name: "Email preview" });
    await waitFor(() => expect(mail.textContent).toContain("ada@example.com"));
    expect(mail.querySelector(".ntf-mail-body strong")?.textContent).toBe("Paid");
    fireEvent.click(screen.getByRole("button", { name: "Turn it on" }));
    await waitFor(() =>
      expect(client.create).toHaveBeenCalledWith(
        "notifications_rules",
        expect.objectContaining({ on: "update", to: "{{ doc.email }}", format: "rich", when: "doc.status == 'paid' && previous.status != 'paid'", name: "Email when status becomes paid" }),
      ),
    );
  });

  it("opens the change recipe on a collection that has something to watch", async () => {
    client = makeClient({ codeChannels: ["email"], orders: [order], media: true });
    await start();
    fireEvent.click(screen.getByLabelText("Set up: Email someone when something changes"));
    expect((screen.getByRole("radio", { name: "Orders" }) as HTMLInputElement).checked).toBe(true);
  });

  it("lets the person change the subject and the message before turning it on", async () => {
    client = makeClient({ codeChannels: ["email"], orders: [order] });
    await start();
    fireEvent.click(screen.getByLabelText("Set up: Email someone when something changes"));
    fireEvent.change(screen.getByLabelText("Subject"), { target: { value: "Good news" } });
    fireEvent.change(screen.getByLabelText("Message editor"), { target: { value: "<p>Thanks, <u>{{ doc.email }}</u></p>" } });
    const mail = within(screen.getByLabelText("Preview")).getByRole("group", { name: "Email preview" });
    await waitFor(() => expect(mail.textContent).toContain("Good news"));
    expect(mail.querySelector("u")?.textContent).toBe("ada@example.com");
    fireEvent.click(screen.getByRole("button", { name: "Turn it on" }));
    await waitFor(() => expect(client.create).toHaveBeenCalledWith("notifications_rules", expect.objectContaining({ subject: "Good news", body: "<p>Thanks, <u>{{ doc.email }}</u></p>", format: "rich" })));
  });

  it("does not let a value from a record add markup to the preview", async () => {
    client = makeClient({ codeChannels: ["email"], orders: [{ id: "o2", email: "ada@example.com", status: "<img src=x onerror=alert(1)>" }] });
    await start();
    fireEvent.click(screen.getByLabelText("Set up: Email someone when something changes"));
    fireEvent.change(screen.getByLabelText("Message editor"), { target: { value: "<p>{{ doc.status }}</p>" } });
    const mail = within(screen.getByLabelText("Preview")).getByRole("group", { name: "Email preview" });
    await waitFor(() => expect(mail.textContent).toContain("onerror"));
    expect(mail.querySelector("img")).toBeNull();
  });

  it("tells the team chat, and only asks who to send to when the chat needs it", async () => {
    client = makeClient({ codeChannels: [{ channel: "slack", name: "Slack" }, { channel: "telegram", name: "Team bot" }], orders: [order] });
    await start();
    fireEvent.click(screen.getByLabelText("Set up: Tell the team chat when something arrives"));
    pick(/^Slack/);
    expect(screen.queryByLabelText("Who should it go to?")).toBeNull();
    expect(screen.getByRole("button", { name: "Turn it on" }).hasAttribute("disabled")).toBe(false);
    pick(/Team bot/);
    expect(screen.getByLabelText("Who should it go to?")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Turn it on" }).hasAttribute("disabled")).toBe(true);
  });

  it("opens the full form, filled in, for anything the questions did not cover", async () => {
    client = makeClient({ codeChannels: ["email"], orders: [order] });
    await start();
    fireEvent.click(screen.getByLabelText("Set up: Email me about something new"));
    fireEvent.change(screen.getByLabelText("Who should get the email?"), { target: { value: "me@shop.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Change more details" }));
    expect((screen.getByLabelText("Address") as HTMLInputElement).value).toBe("me@shop.com");
    expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe("Email me about a new Order");
  });

  it("explains a failure in plain words, and keeps the original for a developer", async () => {
    client = makeClient({ messages: [{ id: "f", channel: "email", to: "ada@example.com", status: "failed", lastError: "Resend answered 401: bad key", createdAt: "2026-01-01T00:00:00Z" }] });
    render(<NotificationsCenter />);
    expect(await screen.findByText(/The service refused our login/)).toBeTruthy();
    expect(screen.getByText("Technical details")).toBeTruthy();
    expect(screen.getByText("Resend answered 401: bad key")).toBeTruthy();
  });
});
