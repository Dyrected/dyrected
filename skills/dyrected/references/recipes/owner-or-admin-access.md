# Let owners edit records while admins manage everything

Records should belong to one user, but administrators still need a way to review or fix any entry.

Scope writes to the owner by default and return `true` for admin users when they need broader access.

```ts
import { defineCollection, defineRelationshipField, defineTextField } from "@dyrected/core";

const ownerConstraint = (user?: { sub?: string; roles?: string[] }) => {
  if (user?.roles?.includes("admin")) return true;
  return user?.sub ? { owner: { equals: user.sub } } : false;
};

export const Tickets = defineCollection({
  slug: "tickets",
  access: {
    read: ({ user }) => ownerConstraint(user),
    create: ({ user }) => Boolean(user?.sub),
    update: ({ user }) => ownerConstraint(user),
    delete: ({ user }) => ownerConstraint(user),
  },
  hooks: {
    beforeChange: [
      ({ data, operation, user }) => {
        if (operation !== "create") return data;
        if (!user?.sub) throw new Error("Authentication is required.");
        return { ...data, owner: user.sub };
      },
    ],
  },
  fields: [
    defineTextField({ name: "subject", label: "Subject", required: true }),
    defineRelationshipField({
      name: "owner",
      label: "Owner",
      relationTo: "users",
      required: true,
      admin: { readOnly: true },
    }),
  ],
});
```

Docs: https://docs.dyrected.com/docs/examples-and-recipes/library/owner-or-admin-access
