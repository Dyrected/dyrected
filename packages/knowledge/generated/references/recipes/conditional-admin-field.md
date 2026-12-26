# Show an Admin field only when it is relevant

Some fields only make sense after an editor has made an earlier choice.

Use an Admin condition to hide irrelevant fields until the current form state makes them useful.

```ts
import { defineCollection, defineNumberField, defineTextField, expr } from "@dyrected/core";

export const Orders = defineCollection({
  slug: "orders",
  fields: [
    defineTextField({ name: "couponCode", label: "Coupon code" }),
    defineNumberField({
      name: "discountPercent",
      label: "Discount percentage",
      admin: { condition: expr.notEmpty("couponCode") },
    }),
  ],
});
```

Docs: https://docs.dyrected.com/docs/examples-and-recipes/library/conditional-admin-field
