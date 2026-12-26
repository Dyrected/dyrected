# Access rules and public input

A collection or global without `access` is open to anyone who can reach the API. Set all the rules.

```ts
// Public content
access: { read: true, create: "user != null", update: "user != null", delete: "user != null" }

// A public inbox: anyone can send, only staff can read
access: { read: "user != null", create: true, update: "user != null", delete: "user != null" }

// Admin accounts
access: { read: "'admin' in user.roles", /* and the same for create, update, delete */ }
```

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

For upload collections, limit the types with `allowedMimeTypes`.
