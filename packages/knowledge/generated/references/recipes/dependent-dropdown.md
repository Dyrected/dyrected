# Update a dropdown from another field

The valid options for one field depend on what the editor picked in another field.

Update select options from sibling field data so the next choice stays constrained by the current form state.

```ts
import { defineCollection, defineSelectField } from "@dyrected/core";

export const Locations = defineCollection({
  slug: "locations",
  fields: [
    defineSelectField({
      name: "country",
      label: "Country",
      required: true,
      options: [
        { label: "Nigeria", value: "ng" },
        { label: "United States", value: "us" },
      ],
    }),
    defineSelectField({
      name: "region",
      label: "State or region",
      required: true,
      options: [],
      admin: {
        hooks: {
          options: ({ siblingData }) => {
            if (siblingData.country === "ng") return ["Lagos", "Abuja", "Oyo"];
            if (siblingData.country === "us")
              return ["California", "New York", "Texas"];
            return [];
          },
        },
      },
    }),
  ],
});
```

Docs: https://docs.dyrected.com/docs/examples-and-recipes/library/dependent-dropdown
