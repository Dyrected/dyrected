# Dyrected in the ChatGPT and Codex plugin directory

Everything OpenAI's plugin submission needs, kept here so the next version starts from the last one.

| File or folder | What it is |
| --- | --- |
| [`plugin/`](./plugin) | The package you upload: listing details, test cases, server address and logo |
| [`submission.md`](./submission.md) | The listing text and test cases in a readable form |
| [`demo/`](./demo) | The sample project the reviewers test against |
| [`video-script.md`](./video-script.md) | What to show in the demo video |

## Build the upload file

Change `version` in [`plugin/plugin.json`](./plugin/plugin.json), then run this from `marketplace/openai`:

```bash
rm -f dyrected-plugin.zip && (cd plugin && zip -qr ../dyrected-plugin.zip . -x '.*' '*/.*')
```

Upload the ZIP at [platform.openai.com/plugins](https://platform.openai.com/plugins).

## Domain verification

OpenAI shows a token when you connect the server. Set it as `OPENAI_APPS_CHALLENGE` on the production Cloud app and
redeploy. It is then served at `https://mcp.dyrected.com/.well-known/openai-apps-challenge`. Keep it set.
