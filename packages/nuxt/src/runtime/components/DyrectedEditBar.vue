<script setup lang="ts">
import { useRuntimeConfig } from '#app'
import { DyrectedEditBar as Bar } from '@dyrected/vue'

/** The "Edit this page" button, with the admin address and project ID filled in from your Nuxt config. */
const props = defineProps<{
  /** Where the admin is mounted. A path on this website, or a full URL. @default "/admin" */
  adminUrl?: string
  /** Project ID, when the project uses one. Must match the one the admin uses. */
  projectId?: string
  /** The words on the button. @default "Edit this page" */
  label?: string
  /** Which bottom corner the button sits in. @default "bottom-right" */
  position?: 'bottom-right' | 'bottom-left'
  /** Where the button goes on a page with no edit target. Without it the button is hidden there. */
  fallbackUrl?: string
  /** How long this browser counts as an editor's, in seconds. @default 31536000 (365 days) */
  cookieMaxAgeSeconds?: number
}>()

const config = useRuntimeConfig().public.dyrected as { adminUrl?: string; projectId?: string }
</script>

<template>
  <Bar
    v-bind="props"
    :admin-url="props.adminUrl ?? config.adminUrl"
    :project-id="props.projectId ?? config.projectId"
  />
</template>
