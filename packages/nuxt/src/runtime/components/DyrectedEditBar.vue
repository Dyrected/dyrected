<script setup lang="ts">
import { useRuntimeConfig } from '#app'
import { DyrectedEditBar as Bar } from '@dyrected/vue'

/** The "Edit this page" button, with the admin address and project ID filled in from your Nuxt config. */
const props = defineProps<{
  adminUrl?: string
  projectId?: string
  label?: string
  position?: 'bottom-right' | 'bottom-left'
  fallbackUrl?: string
  hintRoute?: string
  cookieMaxAgeSeconds?: number
}>()

const config = useRuntimeConfig().public.dyrected as { adminUrl?: string; projectId?: string }
</script>

<template>
  <Bar
    v-bind="props"
    :admin-url="props.adminUrl ?? config.adminUrl"
    :project-id="props.projectId ?? config.projectId"
    :hint-route="props.hintRoute ?? '/api/_dyrected/edit-hint'"
  />
</template>
