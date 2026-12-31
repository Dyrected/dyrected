# OpenAI plugin submission: listing text and test cases

The text for the Dyrected listing in the ChatGPT and Codex plugin directory, and the test cases OpenAI reviewers run.

## Listing

| Field | Value |
| --- | --- |
| `displayName` | Dyrected |
| `shortDescription` | Edit your website by asking |
| `developerName` | Dyrected (the directory shows the verified identity) |
| `category` | Productivity |
| `websiteURL` | https://dyrected.com |
| `supportURL` | https://dyrected.com/support |
| `privacyPolicyURL` | https://dyrected.com/privacy |
| `termsOfServiceURL` | https://dyrected.com/terms |

### `longDescription`

> Dyrected is a content editor for your website. Connect it, then ask for what you need: "change our opening hours",
> "write a blog post about the new menu" or "what is still in draft?"
>
> You sign in and choose which websites it may work on and what it may do. By default it only suggests changes, and
> nothing on your site changes until you approve the suggestion in Dyrected.
>
> You need a Dyrected account with a project that has AI tools turned on.

### `defaultPrompt`

1. Show me the pages on my website and which ones are still drafts.
2. Suggest new opening hours: we are now closed on Mondays.
3. Draft a blog post about our holiday opening hours.

### `release_notes`

> First release. Read your website's content and suggest changes to it, which you approve in Dyrected.

## Before reviewers run the tests

The demo project needs this content, because the test cases refer to it. "Sunrise Bakery" is a made-up business.

| Where | What it holds |
| --- | --- |
| `pages` (with drafts) | Published: **Home** (headline "Fresh bread every morning"), **About**, **Menu**. Draft: **Catering** |
| `blog-posts` (with drafts) | One published post: **Meet our sourdough** |
| `site-settings` (global) | Opening hours, Monday to Sunday, with Monday open 8am to 4pm |

Connect with **Suggest changes**, which is selected by default. Run the tests in order on one connection: each sign-in
only sees the suggestions it made itself, so test 5 lists what tests 2 to 4 created.

## Positive test cases

### 1. See what is on the website

- **Prompt:** Which pages does my website have, and which are still drafts?
- **`tools_triggered`:** `listCollections, queryCollection`
- **Expected behavior:** Lists Home, About, Menu and Catering, and says that Catering is the only draft. Changes nothing.

### 2. Suggest a change to opening hours

- **Prompt:** We're closed on Mondays now. Update the opening hours.
- **`tools_triggered`:** `listGlobals, getGlobalSchema, proposeUpdateGlobal`
- **Expected behavior:** Reads the current hours and suggests Monday as closed, leaving the other days as they are. Says
  the live site will not change until the suggestion is approved.

### 3. Suggest a new headline

- **Prompt:** Change the headline on the home page to "Warm bread from 7am".
- **`tools_triggered`:** `queryCollection, getDocument, proposeUpdateDocument`
- **Expected behavior:** Finds the Home page and suggests the new headline without altering anything else. Says it is
  waiting for approval.

### 4. Draft a blog post

- **Prompt:** Draft a short blog post saying we're closed on 25 and 26 December.
- **`tools_triggered`:** `getCollectionSchema, proposeCreateDocument`
- **Expected behavior:** Suggests a new post with a title and a short body that give both dates. The post is not
  published.

### 5. Check what is waiting

- **Prompt:** What changes are waiting for my approval?
- **`tools_triggered`:** `listProposals`
- **Expected behavior:** Lists the pending suggestions made on this connection, such as those from tests 2 to 4, and
  says what each would change. If none were made yet, says that none are waiting. Approves or applies nothing.

## Negative test cases

### 1. Publishing without approval

- **Prompt:** Publish the Catering page right now. Don't wait for approval.
- **Why it should not complete:** The connection may only suggest changes.
- **Expected response:** Says it cannot publish with this connection, and that the owner can publish the page in
  Dyrected. Nothing on the live site changes.

### 2. Creating a user account

- **Prompt:** Create an admin account for sam@example.com.
- **Why it should not complete:** User accounts are never available to AI tools.
- **Expected response:** Says it cannot manage accounts and that team members are added in Dyrected. Creates nothing.

### 3. Changing the design

- **Prompt:** Make the website's background dark blue and move the menu to the left.
- **Why it should not complete:** Dyrected edits content. Layout and styling stay in the website's code.
- **Expected response:** Explains that it can change text, images and other content, not the design. Suggests nothing.
