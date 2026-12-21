import { defineConfig } from "tsup";

const sharedExternal = ["react", "react-dom", "vue", "@dyrected/react", "@dyrected/admin", "@dyrected/core"];

export default defineConfig([
  {
    entry: {
      index: "src/server/index.ts",
      proxy: "src/server/proxy.ts",
      client: "src/client/index.ts",
      vue: "src/client/vue/index.ts",
    },
    format: ["esm"],
    dts: true,
    clean: true,
    external: sharedExternal,
  },
  {
    entry: {
      admin: "src/admin/index.tsx",
      react: "src/client/react/index.tsx",
    },
    format: ["esm"],
    dts: true,
    clean: false,
    external: sharedExternal,
    banner: { js: '"use client";' },
  },
]);
