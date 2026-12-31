# 03 — Ask my developer

**Status:** In review (2026-12-31). Left: Cloud sandbox check, and trying it on a real phone. · **Phase:** Next, after 01 and 02 · **Depends on:** — · **Index:** [README](README.md)

## Outcome

A client who is stuck on any content taps **Ask my developer** and lands in WhatsApp or email, with a message already saying what they were looking at.

No database, request list, notifications or threads.

## Configuration

The developer picks one channel.

```ts
export default defineConfig({
  admin: {
    askDeveloper: { whatsapp: "+2348012345678" },
    // or: askDeveloper: { email: "dev@example.com" },
  },
});
```

```ts
export interface AdminConfig {
  /**
   * Adds an "Ask my developer" button to every content screen.
   * Signed-in users can see the number or address. Leave unset to hide the button.
   */
  askDeveloper?:
    | { whatsapp: string; email?: never } // international format, with country code
    | { email: string; whatsapp?: never };
}
```

It is plain JSON, so it works on Cloud and can differ per client with a per-request config. `/api/schemas` does not send it to signed-out callers.

## Where the button appears

Every document and global, with or without a preview: the document editor, the global editor and the detail page.

## The message

```
Hi, I need help with Pages → Home.
Page: https://www.example.com/
Editor: https://www.example.com/admin/collections/pages/123/edit
From: Ada Okafor
```

- `Page` is included only when the content has a `previewUrl`.
- The client can change the text before sending. Nothing is sent for them.
- No field values are put in the message.
- A new, unsaved document links to its collection.

| Channel | Link |
| --- | --- |
| WhatsApp | `https://wa.me/<digits only>?text=<encoded message>` |
| Email | `mailto:<address>?subject=<encoded>&body=<encoded message>` |

Encode every value. WhatsApp opens in a new tab, so unsaved edits are not lost.

## Pattern notes

Reuse the `documentActions` list in `edit-page.tsx`, and match the existing header buttons in `editor-page.tsx` and the detail page.

## Tasks

- [x] Type and TSDoc
- [x] Message and link builder, with tests for encoding and both channels
- [x] Button on the three screens
- [x] `doctor`: number without a country code, or an invalid email
- [x] Docs, skill reference
- [ ] Cloud sandbox check, including a per-request config

## Acceptance

- [x] With nothing configured, no button
- [ ] WhatsApp and email each open with the right message on desktop and phone
- [ ] Unsaved edits are still there when the client comes back

## Success criteria

| Outcome | Target | How to measure |
| --- | --- | --- |
| Clients can ask without help | 4 of 5 send a message in under 30 seconds | Watch 5 non-developers |
| Developers know what is meant | No follow-up asking "which page?" | Ask pilot developers |

If pilot clients use it often and developers lose track, consider a request list with statuses in the admin.

## Screenshots (`screenshots/03/`)

`button-document`, `button-global`, `button-detail`, each at desktop and mobile.

**Skills:** `ui-ux-active`.
