---
"dyrected": minor
"@dyrected/knowledge": minor
---

`.dyrected/ai-rules.md` is now about 60 lines instead of 1,100: the rules an agent must not break, the commands, and where the detail lives. Run `npx dyrected upgrade`, or `npx dyrected generate:ai-rules`, to replace the long file in an existing project. If you added your own notes to it, move them to `AGENTS.md` first.

`npx dyrected init` now offers to install the Dyrected skill. With `--yes`, or without a terminal, it prints the command and downloads nothing.
