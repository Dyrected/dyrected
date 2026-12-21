import { createNuxtSubmitHandler } from "@dyrected/plugin-form-builder/proxy";

export default defineEventHandler(
  createNuxtSubmitHandler({
    dyrectedUrl: (event) => {
      if (process.env.DYRECTED_INTERNAL_URL) return process.env.DYRECTED_INTERNAL_URL;
      const config = useRuntimeConfig().public.dyrected as { baseUrl?: string };
      const base = config.baseUrl || "/dyrected";
      return base.startsWith("/") ? `${getRequestURL(event).origin}${base}` : base;
    },
    secret: () => process.env.FORM_BUILDER_SECRET ?? "",
  }),
);
