import { createHmac, randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createDyrectedApp } from "../core/src/app.js";
import { defineCollection, defineConfig } from "../core/src/index.js";
import { defineEndpoint, hmacSignature } from "../core/src/endpoints/index.js";
import type { DatabaseAdapter } from "@dyrected/core";

const SECRET = "e2e-endpoint-secret";

/**
 * Runs endpoints on a real database adapter.
 *
 * The claim that keeps a repeated delivery from running twice is a plain insert that only one caller can
 * win, so it is checked here under concurrency, and by counting rows in the database afterwards.
 */
export function runEndpointsE2E(
  name: string,
  createAdapter: () => DatabaseAdapter | Promise<DatabaseAdapter>,
  options: { skip?: boolean } = {},
) {
  const suite = options.skip ? describe.skip : describe;

  suite(`${name} endpoints (end to end)`, () => {
    async function setup(handlerFails = () => false) {
      process.env.E2E_ENDPOINT_SECRET = SECRET;
      const db = await createAdapter();
      const config = defineConfig({
        db,
        collections: [
          defineCollection({
            slug: "e2e_orders",
            access: {
              read: ({ user }) => user?.service === "billing",
              create: ({ user }) => user?.service === "billing",
            },
            fields: [
              { name: "reference", type: "text" },
              { name: "attempt", type: "number" },
            ],
          }),
        ],
        endpoints: [
          defineEndpoint({
            name: "billing",
            verify: hmacSignature({ secret: "E2E_ENDPOINT_SECRET", header: "x-signature", algorithm: "sha256" }),
            idempotencyKey: ({ body }) => (body as { reference?: string }).reference,
            async handler({ body, server }) {
              // A slow handler, so concurrent duplicates arrive while the first is still running.
              await new Promise((resolve) => setTimeout(resolve, 60));
              if (handlerFails()) throw new Error("try later");
              await server.collection("e2e_orders").create({ reference: (body as { reference: string }).reference });
              return { received: true };
            },
          }),
        ],
      } as never);
      const app = await createDyrectedApp(config);
      const post = (body: string, signature = createHmac("sha256", SECRET).update(body).digest("hex")) =>
        app.request("/api/webhooks/billing", {
          method: "POST",
          headers: { "content-type": "application/json", "x-signature": signature },
          body,
        });
      const rows = async (reference: string) =>
        (await db.find({ collection: "e2e_orders", where: { reference: { equals: reference } }, limit: 50 })).total;
      return { post, rows };
    }

    it("writes through the service actor's access, and changes nothing for a forged call", async () => {
      const { post, rows } = await setup();
      const reference = `ref-${randomUUID()}`;
      const body = JSON.stringify({ reference });

      expect((await post(body, "0".repeat(64))).status).toBe(401);
      expect(await rows(reference)).toBe(0);

      expect((await post(body)).status).toBe(200);
      expect(await rows(reference)).toBe(1);
    });

    it("runs the handler once when the same delivery arrives many times at once", async () => {
      const { post, rows } = await setup();
      const reference = `ref-${randomUUID()}`;
      const body = JSON.stringify({ reference });

      const responses = await Promise.all(Array.from({ length: 12 }, () => post(body)));
      const statuses = responses.map((res) => res.status);

      // One delivery ran. The others were told to come back (409) or, if they were late, got its answer (200).
      expect(statuses.filter((status) => status === 200).length).toBeGreaterThanOrEqual(1);
      expect(statuses.every((status) => status === 200 || status === 409)).toBe(true);
      expect(await rows(reference)).toBe(1);

      // After it finished, a repeat gets the stored answer and writes nothing.
      const repeat = await post(body);
      expect(repeat.status).toBe(200);
      expect(await repeat.json()).toEqual({ received: true });
      expect(await rows(reference)).toBe(1);
    });

    it("lets the provider's retry run again after a handler failed", async () => {
      let fail = true;
      const { post, rows } = await setup(() => fail);
      const reference = `ref-${randomUUID()}`;
      const body = JSON.stringify({ reference });

      expect((await post(body)).status).toBe(500);
      expect(await rows(reference)).toBe(0);

      fail = false;
      expect((await post(body)).status).toBe(200);
      expect(await rows(reference)).toBe(1);
    });
  });
}
