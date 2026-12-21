import { createNextSubmitHandler } from "@dyrected/plugin-form-builder/proxy";

export const POST = createNextSubmitHandler({
  dyrectedUrl: (request) => process.env.DYRECTED_INTERNAL_URL || new URL("/dyrected", request.url).toString(),
  secret: () => process.env.FORM_BUILDER_SECRET ?? "",
});
