import { defineCollection, defineConfig } from "../index.js";
import { testEndpoint } from "../testing.js";
const config = defineConfig({ collections: [defineCollection({ slug: "a", fields: [{ name: "t", type: "text" }] })], globals: [] });
// What `defineConfig` returns has to be accepted as it is.
export const callsWithDefinedConfig = () => testEndpoint(config, "x");
