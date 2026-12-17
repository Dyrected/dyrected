// @vitest-environment jsdom
import { cleanup, configure, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The page loads in two steps, so give a slow machine more than the default second.
configure({ asyncUtilTimeout: 5000 });

const notify = { success: vi.fn(), error: vi.fn() };
let client: ReturnType<typeof makeClient>;

vi.mock("@dyrected/react", () => ({
  useAdminClient: () => client,
  useAdminNotify: () => notify,
}));

import { NotificationsCenter } from "../admin.js";

type Doc = Record<string, any>;

interface Seed {
  managed?: boolean;
  codeChannels?: string[];
  canStoreSecrets?: boolean;
  messages?: Doc[];
  channels?: Doc[];
  rules?: Doc[];
  orders?: Doc[];
}

function makeClient(seed: Seed = {}) {
  const { managed = true, codeChannels = ["slack", "email"], canStoreSecrets = true, messages = [], channels = [], rules = [], orders = [] } = seed;
  const total = (status: string) => messages.filter((doc) => doc.status === status).length;
  const schemas = {
    collections: [
      { slug: "notifications_messages", fields: [] },
      ...(managed
        ? [
            { slug: "notifications_channels", fields: [{ name: "capabilities", defaultValue: { codeChannels, canStoreSecrets, collections: ["orders"] } }] },
            { slug: "orders", fields: [{ name: "email" }, { name: "status" }] },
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
  notify.success.mockReset();
  notify.error.mockReset();
  client = makeClient();
});
afterEach(cleanup);

const tab = (name: string) => screen.getByRole("tab", { name });
const save = (channel: string) => fireEvent.click(within(screen.getByRole("form", { name: channel })).getByText("Save"));

describe("the Notifications page", () => {
  it("lists only the channels that can send, and what to type for each", async () => {
    render(<NotificationsCenter />);
    await screen.findByText("Send a test message");
    const options = Array.from((screen.getByLabelText("Channel") as HTMLSelectElement).options).map((option) => option.value);
    expect(options).toEqual(["email", "slack"]);
    fireEvent.change(screen.getByLabelText("Channel"), { target: { value: "slack" } });
    expect(screen.getByPlaceholderText("#alerts")).toBeTruthy();
  });

  it("queues a test message and shows the server's reason when it is refused", async () => {
    render(<NotificationsCenter />);
    await screen.findByText("Send a test message");
    fireEvent.change(screen.getByLabelText("Channel"), { target: { value: "email" } });
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "ada@example.com" } });
    fireEvent.click(screen.getByText("Send test message"));

    await waitFor(() =>
      expect(client.create).toHaveBeenCalledWith(
        "notifications_messages",
        expect.objectContaining({ channel: "email", to: "ada@example.com", subject: "Test message from Dyrected", rule: "Test message" }),
      ),
    );
    await waitFor(() => expect(notify.success).toHaveBeenCalled());

    client.create.mockRejectedValueOnce(new Error("Enter a valid email address."));
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "nope" } });
    fireEvent.click(screen.getByText("Send test message"));
    expect((await screen.findByRole("alert")).textContent).toBe("Enter a valid email address.");
  });

  it("shows counts and the log, names the rule behind each message, and only offers Retry for a failed one", async () => {
    client = makeClient({
      messages: [
        { id: "a", channel: "email", to: "ada@example.com", rule: "Order paid", status: "sent", sentAt: "2026-01-01T00:00:00Z" },
        { id: "b", channel: "slack", to: "#alerts", status: "failed", lastError: "Slack answered 404: no_service" },
      ],
    });
    render(<NotificationsCenter />);
    await screen.findByText("Delivery log");
    expect(screen.getByText("Slack answered 404: no_service")).toBeTruthy();
    expect(screen.getByText("Order paid")).toBeTruthy();
    expect(screen.getByText("Sent from code")).toBeTruthy();
    expect(screen.getAllByText("Retry")).toHaveLength(1);

    fireEvent.click(screen.getByText("Retry"));
    await waitFor(() => expect(client.update).toHaveBeenCalledWith("notifications_messages", "b", expect.objectContaining({ status: "pending", attempts: 0 })));
  });

  it("explains an empty log", async () => {
    render(<NotificationsCenter />);
    expect(await screen.findByText(/No messages yet/)).toBeTruthy();
  });

  it("shows only the log when the admin is not managing rules and channels", async () => {
    client = makeClient({ managed: false });
    render(<NotificationsCenter />);
    await screen.findByText(/No channel is set up yet|Delivery log/);
    expect(screen.queryByRole("tab")).toBeNull();
  });
});

describe("the Channels tab", () => {
  it("shows code channels as read-only and lets an admin set up another, without ever showing a secret", async () => {
    client = makeClient({ channels: [{ id: "t1", channel: "telegram", enabled: true, secret: "••••••••", updatedAt: "x" }] });
    render(<NotificationsCenter />);
    await screen.findByText("Send a test message");
    fireEvent.click(tab("Channels"));

    expect(await screen.findAllByText("Set in code")).toHaveLength(2);
    // The saved Telegram secret is a mask: it is a placeholder, never a value.
    const token = screen.getByLabelText("Bot token") as HTMLInputElement;
    expect(token.value).toBe("");
    expect(token.placeholder).toBe("••••••••");

    fireEvent.change(token, { target: { value: "123456:NEW" } });
    save("Telegram");
    await waitFor(() =>
      expect(client.update).toHaveBeenCalledWith("notifications_channels", "t1", expect.objectContaining({ channel: "telegram", secret: "123456:NEW" })),
    );
  });

  it("leaves the secret out of the save when the field is empty, so the saved one is kept", async () => {
    client = makeClient({ channels: [{ id: "t1", channel: "telegram", enabled: true, secret: "••••••••", updatedAt: "x" }] });
    render(<NotificationsCenter />);
    await screen.findByText("Send a test message");
    fireEvent.click(tab("Channels"));
    await screen.findByLabelText("Bot token");
    save("Telegram");
    await waitFor(() => expect(client.update).toHaveBeenCalled());
    expect((client.update.mock.calls[0] as unknown[])[2]).not.toHaveProperty("secret");
  });

  it("explains why a secret cannot be stored when the app has no encryption key", async () => {
    client = makeClient({ canStoreSecrets: false });
    render(<NotificationsCenter />);
    await screen.findByText("Send a test message");
    fireEvent.click(tab("Channels"));
    expect(((await screen.findByLabelText("Bot token")) as HTMLInputElement).disabled).toBe(true);
    expect(screen.getAllByText(/needs the plugin's encryptionKey option/).length).toBeGreaterThan(0);
  });

  it("shows the server's reason when a channel is refused", async () => {
    render(<NotificationsCenter />);
    await screen.findByText("Send a test message");
    fireEvent.click(tab("Channels"));
    client.create.mockRejectedValueOnce(new Error("Telegram needs the bot token from BotFather."));
    await screen.findByLabelText("Bot token");
    save("Telegram");
    expect((await screen.findByRole("alert")).textContent).toBe("Telegram needs the bot token from BotFather.");
  });
});

describe("the Rules tab", () => {
  const existing = { id: "r1", name: "Order paid", enabled: true, collection: "orders", on: "update", channel: "email", to: "{{ doc.email }}", body: "Hi" };

  it("lists rules and turns one off", async () => {
    client = makeClient({ rules: [existing] });
    render(<NotificationsCenter />);
    await screen.findByText("Send a test message");
    fireEvent.click(tab("Rules"));
    expect(await screen.findByText("Order paid")).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Turn Order paid on or off"));
    await waitFor(() => expect(client.update).toHaveBeenCalledWith("notifications_rules", "r1", { enabled: false }));
  });

  it("previews a rule against the latest document before it is saved, then saves it", async () => {
    client = makeClient({ orders: [{ id: "o1", email: "ada@example.com", status: "paid" }] });
    render(<NotificationsCenter />);
    await screen.findByText("Send a test message");
    fireEvent.click(tab("Rules"));
    fireEvent.click(await screen.findByText("New rule"));

    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Order confirmation" } });
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "{{ doc.email }}" } });
    fireEvent.change(screen.getByLabelText("Message"), { target: { value: "Order is {{ doc.status }}" } });
    await waitFor(() => expect(screen.getByLabelText("Preview").textContent).toContain("this would send to ada@example.com"));
    expect(screen.getByLabelText("Preview").textContent).toContain("Order is paid");

    fireEvent.click(screen.getByText("Save rule"));
    await waitFor(() =>
      expect(client.create).toHaveBeenCalledWith(
        "notifications_rules",
        expect.objectContaining({ name: "Order confirmation", collection: "orders", on: "create", channel: "email", to: "{{ doc.email }}" }),
      ),
    );
  });

  it("flags an unreadable condition and a placeholder that is not a field", async () => {
    client = makeClient({ orders: [{ id: "o1", email: "ada@example.com" }] });
    render(<NotificationsCenter />);
    await screen.findByText("Send a test message");
    fireEvent.click(tab("Rules"));
    fireEvent.click(await screen.findByText("New rule"));

    fireEvent.change(screen.getByLabelText("Only if (optional)"), { target: { value: "doc.status ==" } });
    await waitFor(() => expect(screen.getByLabelText("Preview").textContent).toContain("cannot be read"));

    fireEvent.change(screen.getByLabelText("Only if (optional)"), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("Message"), { target: { value: "Hi {{ doc.nmae }}" } });
    expect((await screen.findByRole("status")).textContent).toContain("doc.nmae is not a field of orders");
  });
});
