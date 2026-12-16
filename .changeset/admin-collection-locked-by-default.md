---
"@dyrected/core": minor
---

Security, behaviour change: the admin auth collection is now locked by default. Before, a collection with no `access` rules could be listed, and admins created, edited and deleted, without signing in.

For each operation with no rule, administrators are allowed, other users of the collection can only read and update their own record, and everyone else is refused. Rules you declare are unchanged.

Check these if you relied on the old default: a public page that shows fields from the admin collection (for example a post's author name) now receives only the ID, public sign-up into the collection used for admins is refused, and non-admins can no longer invite users into it. Declare `access.read` or `access.create` on that collection to allow them.
