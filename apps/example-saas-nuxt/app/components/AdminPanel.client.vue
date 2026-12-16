<script setup lang="ts">
import "@dyrected/admin/styles";
import RsvpLink from "~/components/RsvpLink.vue";
import AuthorAnalytics from "~/components/AuthorAnalytics.vue";
import InventoryHubPage from "~/components/admin/InventoryHubPage.vue";

const { preference, systemTheme, setTheme } = useTheme();

const customComponents = {
  fields: {
    rsvpLink: RsvpLink,
  },
  AuthorAnalytics,
  pages: {
    "catalog.inventoryHub": InventoryHubPage,
  },
};

const runtimeConfig = useRuntimeConfig();
const dyrectedUrl = runtimeConfig.public.dyrected.baseUrl;
const dyrectedApiKey = runtimeConfig.public.dyrected.apiKey;
const dyrectedProjectId = runtimeConfig.public.dyrected.projectId || runtimeConfig.public.dyrected.siteId;
</script>

<template>
  <DyrectedAdmin
    :config="{
      baseUrl: dyrectedUrl,
      apiKey: dyrectedApiKey,
      projectId: dyrectedProjectId,
    }"
    :components="customComponents"
    :theme="preference"
    :system-theme="systemTheme"
    :on-theme-change="setTheme"
  />
</template>
