# Access rules and public input

A collection or global without `access` is open to anyone who can reach the API. Set all the rules.

```ts
// "user != null" means any signed-in account, including members or customers.
// Name the roles that should get in.
const staff = "'admin' in user.roles || 'editor' in user.roles";

// Public content: everyone reads, staff change it
access: { read: true, create: staff, update: staff, delete: staff }

// A public inbox: anyone can send, only staff read it
access: { read: staff, create: true, update: staff, delete: staff }

// Admin accounts
access: { read: "'admin' in user.roles", /* and the same for create, update, delete */ }
```

These rules need a `roles` field on the auth collection. Without roles, check which collection the account belongs to, or add them first.

`false` turns an operation off. String rules also work on Cloud. Test as a signed-out visitor: reading a private collection should return 403.

## Check what visitors send

Don't rely on `required`, `maxLength` or an email field to reject bad input: a direct API call can save a record with empty or invalid values. Check in a hook:

```ts
import { ValidationError } from "@dyrected/core";

hooks: {
  beforeChange: [({ data, operation }) => {
    const email = data.email;
    if (operation === "create" && (typeof email !== "string" || !/^\S+@\S+\.\S+$/.test(email))) {
      throw new ValidationError("Enter a valid email address.");
    }
    return data;
  }],
}
```

Then send an empty request and a wrong one, and confirm both are refused. A public endpoint also needs spam protection; the form builder plugin includes it.

## Accounts

The first account created becomes the admin. On a deployed self-hosted site set `DYRECTED_SETUP_TOKEN`, or whoever reaches the admin first can claim it, and set `DYRECTED_JWT_SECRET` to a long random value.

A custom first-account screen reads `client.collection(slug).isInitialized()`. While the collection is empty it returns `requiredFields`, the required text fields such as `name`: ask for them and send them with `registerFirstUser`.

With `adminAuth.mode: "external"`, `first-user` is closed on the admin collection (`403 FIRST_USER_DISABLED`). Only when sign-in accepts existing admins alone (`preprovisioned_only`, or `allowJitProvisioning: false` on every provider) and there is no admin record yet: set `DYRECTED_SETUP_TOKEN` and send it as `setupToken`.

For upload collections, limit the types with `allowedMimeTypes`.

To have an invited person fill in their own details, list the fields in `auth.inviteFields: ['name', 'title']`. The admin's invitation screen asks for them, `required` ones are enforced, and `verifyToken` returns them for a custom page. Set `auth.urls.invite` to send invitations to your own page. Roles stay with whoever sends the invite.
