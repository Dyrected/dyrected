# Demo project for OpenAI's review

This config fills a Dyrected Cloud project with "Sunrise Bakery", a made-up business. The reviewers run the test cases
in [`../submission.md`](../submission.md) against it.

## Set it up

1. At [app.dyrected.com](https://app.dyrected.com), sign up with an email and password that only the reviewers will use.
   Don't sign up with Google: OpenAI needs a login that works with just the email and password.
2. Create a project called **Sunrise Bakery**.
3. Under **API Keys**, copy the project ID and create a secret key.
4. In this folder, copy `.env.example` to `.env` and paste both in. Leave `DYRECTED_URL` as it
   is: deploying uses the Cloud API, not the project's `dyrected.app` address that the
   setup guide shows. Git ignores `.env`.
5. Deploy:

   ```bash
   npm install
   npm run check
   npm run deploy
   ```

6. Under **Project Settings**, open **AI tools** and turn them on.

## Finish the content

1. Open the project's admin, then open **Pages**, **Blog posts** and **Opening hours** once. The sample content is added
   the first time each one is read.
2. Publish **Home**, **About** and **Menu**, and the post **Meet our sourdough**. Leave **Catering** as a draft.
3. Connect ChatGPT with **Suggest changes**, ask it to "suggest a new headline for the About page", and leave that
   suggestion waiting. The fifth test case needs it.

After you run the test cases, reject the suggestions they created, so the reviewers start from the same content.
