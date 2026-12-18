import { describe, expect, it } from "vitest";
import { InMemoryAdapter } from "../conformance/memory-adapter.js";
import { createDyrectedApp } from "../app.js";
import { defineConfig, definePlugin } from "../index.js";
import type { PluginContext } from "../index.js";

/** A plugin whose task writes to its own collection, and reads the app's. */
let context!: PluginContext;
const greetings = definePlugin(() => ({
  name: "greetings",
  pluginApi: 1,
  config: (cfg, ctx) => {
    context = ctx;
    return ctx.compose(
      cfg,
      ctx.addCollection({
        slug: "greetings_sent",
        fields: [{ name: "to", type: "text" }],
        access: { read: false, create: false, update: false, delete: false },
      }),
      ctx.addTask({
        name: "greetings:send",
        run: async () => {
          const server = await ctx.serverClient();
          const people = await server.collection("people").find({}, { overrideAccess: true });
          for (const person of people.docs) {
            await server.collection("greetings_sent").create({ to: person.name }, { overrideAccess: true });
          }
        },
      }),
    );
  },
}));

const install = () =>
  defineConfig({
    db: new InMemoryAdapter(),
    collections: [{ slug: "people", fields: [{ name: "name", type: "text" }] }],
    globals: [],
    plugins: [greetings()],
  });

describe("plugin code at runtime", () => {
  it("reads and writes content through the server client, which applies access rules", async () => {
    const config = install();
    await createDyrectedApp(config);
    const server = await context.serverClient();
    await server.collection("people").create({ name: "Ada" }, { overrideAccess: true });

    await config.tasks![0]!.run({} as never);

    const sent = await server.collection("greetings_sent").find({}, { overrideAccess: true });
    expect(sent.docs.map((doc) => doc.to)).toEqual(["Ada"]);
    // Without overrideAccess the plugin's own rules apply.
    await expect(server.collection("greetings_sent").create({ to: "Eve" })).rejects.toThrow();
  });

  it("shares one client per config", async () => {
    install();
    expect(await context.serverClient()).toBe(await context.serverClient());
  });

  it("refuses to hand out a client while the config is being built", async () => {
    let early!: Promise<unknown>;
    const hasty = definePlugin(() => ({
      name: "hasty",
      pluginApi: 1,
      config: (cfg, ctx) => {
        early = ctx.serverClient();
        early.catch(() => {});
        return cfg;
      },
    }));
    defineConfig({ collections: [], globals: [], plugins: [hasty()] });
    await expect(early).rejects.toThrow(/inside a handler/);
  });
});
