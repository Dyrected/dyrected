import { describe, expect, expectTypeOf, it } from "vitest";
import { createServerClient, type ServerSchemaShape } from "../server-client.js";
import { defineBooleanField, defineCollection, defineConfig, defineGlobal, defineNumberField, defineTextField } from "../index.js";
import type { DyrectedConfig, PaginatedResult } from "../types/index.js";
import { InMemoryAdapter } from "./mocks.js";

const Posts = defineCollection({
  slug: "posts",
  fields: [
    defineTextField({ name: "title", required: true }),
    defineNumberField({ name: "views" }),
    defineBooleanField({ name: "featured" }),
  ],
});

const Settings = defineGlobal({
  slug: "site-settings",
  fields: [defineTextField({ name: "siteName", required: true })],
});

const config = defineConfig({ collections: [Posts], globals: [Settings], db: new InMemoryAdapter() });

// Never executed: these only have to compile.
async function typeChecks() {
  const server = createServerClient(config);

  const post = await server.collection("posts").findOne("1");
  expectTypeOf(post.title).toEqualTypeOf<string>();
  expectTypeOf(post.views).toEqualTypeOf<number | undefined>();
  expectTypeOf(post.id).toEqualTypeOf<string>();

  const list = await server.collection("posts").find();
  expectTypeOf(list).toMatchTypeOf<PaginatedResult<{ title: string }>>();
  expectTypeOf(list.docs[0].title).toEqualTypeOf<string>();

  const settings = await server.global("site-settings").get();
  expectTypeOf(settings.siteName).toEqualTypeOf<string>();

  await server.collection("posts").create({ title: "Hello", views: 3 });
  await server.collection("posts").update("1", { featured: true });
  await server.global("site-settings").update({ siteName: "Acme" });

  // @ts-expect-error — "pots" is not a collection in this config.
  server.collection("pots");
  // @ts-expect-error — "settings" is not a global in this config.
  server.global("settings");
  // @ts-expect-error — views is a number.
  await server.collection("posts").create({ title: "Hello", views: "many" });
  // @ts-expect-error — posts has no field called subtitle.
  await server.collection("posts").update("1", { subtitle: "x" });
  // @ts-expect-error — siteName is text.
  await server.global("site-settings").update({ siteName: 7 });
  // @ts-expect-error — a document read has no field that was never declared.
  post.subtitle;

  // A schema given by hand (an InferSchema or generated DyrectedSchema) works the same way.
  type Handwritten = { collections: { notes: { id: string; body: string } }; globals: Record<never, never> };
  const typed = createServerClient<Handwritten>(config as unknown as DyrectedConfig);
  expectTypeOf((await typed.collection("notes").findOne("1")).body).toEqualTypeOf<string>();
  // @ts-expect-error — not in the schema that was given.
  typed.collection("posts");

  // A config that lost its types does not become `any`.
  const erased = createServerClient(config as unknown as DyrectedConfig);
  const anything = await erased.collection("whatever").findOne("1");
  expectTypeOf(anything.id).toEqualTypeOf<string>();
  expectTypeOf(anything.anyOtherField).toEqualTypeOf<unknown>();

  const shape: ServerSchemaShape = { collections: {}, globals: {} };
  void shape;
}
void typeChecks;

describe("createServerClient types", () => {
  it("are checked by the compiler (see the type assertions above)", () => {
    expect(typeof typeChecks).toBe("function");
  });
});
