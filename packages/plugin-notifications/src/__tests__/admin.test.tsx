// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const notify = { success: vi.fn(), error: vi.fn() };
let client: ReturnType<typeof makeClient>;

vi.mock("@dyrected/react", () => ({
  useAdminClient: () => client,
  useAdminNotify: () => notify,
}));

import { NotificationsCenter } from "../admin.js";

const channelField = { name: "channel", options: [{ label: "Slack", value: "slack" }, { label: "Telegram", value: "telegram" }, { label: "Email", value: "email" }] };

function makeClient(docs: Array<Record<string, unknown>> = []) {
  const total = (status: string) => docs.filter((doc) => doc.status === status).length;
  return {
    getSchemas: vi.fn(async () => ({ collections: [{ slug: "notifications_messages", fields: [channelField] }] })),
    find: vi.fn(async (_slug: string, args: { where?: { status: { equals: string } }; limit: number }) =>
      args.where ? { docs: [], total: total(args.where.status.equals) } : { docs, total: docs.length },
    ),
    create: vi.fn(async () => ({ id: "new" })),
    update: vi.fn(async () => ({})),
  };
}

beforeEach(() => {
  notify.success.mockReset();
  notify.error.mockReset();
  client = makeClient();
});
afterEach(cleanup);

describe("the Notifications page", () => {
  it("lists only the channels the app switched on, and what to type for each", async () => {
    render(<NotificationsCenter />);
    await screen.findByText("Send a test message");
    expect(screen.getAllByText("Slack").length).toBeGreaterThan(0);
    expect(screen.queryByText("WhatsApp")).toBeNull();
    // Slack is first, so its hint is shown.
    expect(screen.getByPlaceholderText("#alerts")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Channel"), { target: { value: "telegram" } });
    expect(screen.getByPlaceholderText("123456789 or @mychannel")).toBeTruthy();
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

  it("shows counts and recent messages, and only offers Retry for a failed one", async () => {
    client = makeClient([
      { id: "a", channel: "email", to: "ada@example.com", rule: "Order paid", status: "sent", sentAt: "2026-01-01T00:00:00Z" },
      { id: "b", channel: "slack", to: "#alerts", status: "failed", lastError: "Slack answered 404: no_service" },
    ]);
    render(<NotificationsCenter />);
    await screen.findByText("Delivery log");
    expect(screen.getByText("Slack answered 404: no_service")).toBeTruthy();
    expect(screen.getByText("Order paid")).toBeTruthy();
    expect(screen.getByText("Sent from code")).toBeTruthy();
    expect(screen.getAllByText("Retry")).toHaveLength(1);

    fireEvent.click(screen.getByText("Retry"));
    await waitFor(() => expect(client.update).toHaveBeenCalledWith("notifications_messages", "b", expect.objectContaining({ status: "pending", attempts: 0 })));
  });

  it("explains an empty outbox", async () => {
    render(<NotificationsCenter />);
    expect(await screen.findByText(/No messages yet/)).toBeTruthy();
  });
});
