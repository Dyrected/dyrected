<template>
  <div ref="container" class="dyrected-admin-wrapper"></div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, nextTick, watch, computed, getCurrentInstance } from "vue";
import * as React from "react";
import * as ReactDOM from "react-dom";
import { wrapComponents } from "../bridge/react-in-vue";
import type { AdminComponents, AdminThemeController, AdminThemePreference, ResolvedAdminTheme } from "@dyrected/admin/public";
import { createAdminThemeController, mergeAdminComponents } from "@dyrected/admin/public";

// Ensure a fallback `window.require` shim exists in browser ESM environments (e.g. Nuxt, Vite)
// so that any third-party packages with legacy CommonJS require("react") calls resolve gracefully.
if (typeof window !== "undefined") {
  const g = window as any;
  if (typeof g.require === "undefined") {
    const modules: Record<string, any> = {
      react: React,
      "react-dom": ReactDOM,
    };
    g.require = (id: string) => modules[id] || undefined;
  }
}


const props = defineProps<{
  /**
   * The Dyrected configuration object.
   */
  config: {
    apiKey: string;
    projectId?: string;
    siteId?: string;
    baseUrl: string;
  };
  /**
   * Custom components to inject into the Admin UI.
   * Can be raw Vue components; they will be automatically wrapped.
   */
  components?: any;
  /**
   * Component registries that are already React components, for example a plugin's `./admin` export.
   * They are not wrapped. Your own `components` win a key clash.
   */
  pluginComponents?: AdminComponents[];
  /**
   * In development, warn once for each registered component the schema never
   * references. Set to `false` to silence it.
   * @default true
   */
  warnUnusedComponents?: boolean;
  /** Optional externally managed admin theme controller. */
  themeController?: AdminThemeController;
  /** Preferred theme when the wrapper should control the admin theme. */
  theme?: AdminThemePreference;
  /** Current resolved system theme when the wrapper should control the admin theme. */
  systemTheme?: ResolvedAdminTheme;
  /** Called when the admin UI changes the preferred theme. */
  onThemeChange?: (theme: AdminThemePreference) => void;
}>();

const container = ref<HTMLElement | null>(null);
let unmount: (() => void) | null = null;

// Capture the host app's context so wrapped Vue components (custom fields and
// slots) share its plugins, provide/inject, Pinia, and i18n instead of each
// mounting an isolated app.
const appContext = getCurrentInstance()?.appContext ?? null;

// Wrap components for React
const wrappedComponents = computed(() =>
  mergeAdminComponents(...(props.pluginComponents ?? []), wrapComponents(props.components, appContext)),
);
const internalThemeController = createAdminThemeController({
  theme: props.theme,
  systemTheme: props.systemTheme,
  onThemeChange: props.onThemeChange,
});
const activeThemeController = computed(() => props.themeController ?? internalThemeController);

watch(
  () => props.theme,
  (theme) => {
    if (!props.themeController && theme) {
      internalThemeController.setTheme(theme);
    }
  },
);

watch(
  () => props.systemTheme,
  (systemTheme) => {
    if (!props.themeController && systemTheme) {
      internalThemeController.setSystemTheme(systemTheme);
    }
  },
);

const mountAdmin = async () => {
  if (unmount) {
    unmount();
  }

  if (container.value) {
    try {
      const { renderAdminUI } = await import("@dyrected/admin");

      unmount = renderAdminUI(container.value, {
        apiKey: props.config.apiKey,
        projectId: props.config.projectId ?? props.config.siteId,
        baseUrl: props.config.baseUrl,
        isEmbedded: false,
        components: wrappedComponents.value,
        warnUnusedComponents: props.warnUnusedComponents,
        themeController: activeThemeController.value,
      } as any);
    } catch (err) {
      console.error("[DyrectedAdmin] Failed to mount admin UI:", err);
    }
  }
};

onMounted(async () => {
  await nextTick();
  await mountAdmin();
});

// Watch for config, injected components, or controller changes and remount if necessary.
watch(() => [props.config, props.components, props.pluginComponents, props.themeController], mountAdmin, { deep: true });

onUnmounted(() => {
  if (unmount) {
    unmount();
  }
});
</script>

<style scoped>
.dyrected-admin-wrapper {
  height: 100vh;
  width: 100vw;
}
</style>
