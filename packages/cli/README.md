# dyrected

`dyrected` is the command-line tool for Dyrected CMS. Use it to scaffold a project, check your configuration, generate TypeScript types, manage secrets and content backups, and deploy your config to Dyrected Cloud.

## Install

Run commands directly with `npx`, or install the CLI as a dev dependency in your project:

```bash
pnpm add -D dyrected
```

After installing, run `npx dyrected --help` to confirm the CLI is available.

## Quick start

To bootstrap Dyrected in a new or existing project, run the interactive setup command:

```bash
npx dyrected init
```

This creates a starter `dyrected.config.ts` and prints the next steps for connecting your app. When you are ready to deploy your schema, functions, and custom components to Dyrected Cloud, run:

```bash
npx dyrected deploy
```

Before deploying, you can validate your setup locally with `npx dyrected doctor`. It reports misconfigurations and tells you which setting or command fixes each issue.

## Commands

| Command | Purpose |
| --- | --- |
| `init` | Bootstrap Dyrected in your project interactively |
| `deploy` | Bundle your config and deploy it to your Dyrected Cloud project |
| `bundle` | Build the deployable bundle and check Cloud compatibility without deploying |
| `doctor` | Run health and configuration diagnostics on your project |
| `generate:types` | Generate TypeScript interfaces and SDK module augmentation from your schema |
| `generate:ai-rules` | Generate instruction files for AI coding tools |
| `secrets set <name> [value]` | Set a secret that deployed functions read from `process.env` |
| `secrets list` | List configured secret names |
| `secrets delete <name>` | Delete a secret |
| `content export` | Export content from a project for backup |
| `content diff` | Compare local backup content with a project |
| `content import` | Restore or import content into a project |
| `nav pull` | Pull UI navigation preferences into `dyrected.config.ts` |
| `nav push` | Push code-defined navigation to remote or server preferences |
| `plugin create <name>` | Scaffold a new Dyrected plugin package |
| `plugin add <package>` | Add an installed plugin package to your config |
| `upgrade` | Upgrade Dyrected packages in the current package or workspace |
| `sync:schema` | Deprecated alias that runs `deploy` |

Run `npx dyrected <command> --help` to see all flags and examples for any command.

## Links

- Documentation: https://docs.dyrected.com/docs/reference/cli
- Source: https://github.com/Dyrected/dyrected
- Issues: https://github.com/Dyrected/dyrected/issues

## License

BUSL-1.1
