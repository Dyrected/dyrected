# Publishing a new version to the MCP Registry

Dyrected is listed in the [official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers?search=com.dyrected/mcp)
as `com.dyrected/mcp`. The listing comes from [`server.json`](./server.json).

You only need to publish again when the listing changes, such as its title, description or server address. Shipping new
Cloud code doesn't require it.

## Before you start

- Install the publisher with `brew install mcp-publisher`.
- Get the private key from whoever keeps it, or from the team password manager. Save it as
  `~/.config/mcp-publisher/dyrected.com.key.pem`, then run `chmod 600` on it. Never commit it or paste it anywhere.

## 1. Edit the listing

Make your change in `server.json` and raise `version`, for example from `1.0.0` to `1.0.1`. The registry rejects a
version that already exists. Keep the description to 100 characters or fewer.

Merge the change to `main` through a pull request.

## 2. Check the merged file

Run these from the repository root:

```bash
brew upgrade mcp-publisher   # picks up schema and rule changes
git switch main && git pull
curl -i https://mcp.dyrected.com   # expect 401 with a www-authenticate header
mcp-publisher validate marketplace/server.json
```

If validation says the `$schema` is out of date, update that URL and go back to step 1.

## 3. Log in

The login proves that you own `dyrected.com`, using the key and a DNS record. It lasts five minutes, so do this right
before you publish.

```bash
KEY="$HOME/.config/mcp-publisher/dyrected.com.key.pem"
MCP_PRIVATE_KEY="$(openssl pkey -in "$KEY" -noout -text | sed -n '/priv:/,/pub:/p' | sed '1d;$d' | tr -d ' :\n')" \
  mcp-publisher login dns --domain dyrected.com
```

You should see `✓ Successfully logged in`.

## 4. Publish

This is public, and you can't edit a published version.

```bash
mcp-publisher publish marketplace/server.json
```

You should see `✓ Successfully published`. You may also see `[inconclusive] ... probe-timeout`. That means an optional
online check timed out, and it doesn't stop the publish.

## 5. Confirm it

```bash
curl "https://registry.modelcontextprotocol.io/v0.1/servers?search=com.dyrected/mcp"
```

Your new version should show `"isLatest": true`.

## If something goes wrong

| Problem | Fix |
| --- | --- |
| `Invalid or expired Registry JWT token` | Run step 3 again. |
| Login fails with a signature error | Run `dig TXT dyrected.com +short` and check that the `v=MCPv1` record is there. |
| `Algorithm Ed25519 not found` | Run `brew install openssl@3`, then use `$(brew --prefix openssl@3)/bin/openssl` in place of `openssl`. |
| You published a mistake | Publish a higher version. Then log in and mark the old one as deprecated (see below). |

To mark an old version as deprecated:

```bash
mcp-publisher status --status deprecated --message "Use 1.0.1" com.dyrected/mcp 1.0.0
```

## If the key is lost or leaked

1. Make a new key:

   ```bash
   mkdir -p ~/.config/mcp-publisher
   openssl genpkey -algorithm Ed25519 -out ~/.config/mcp-publisher/dyrected.com.key.pem
   chmod 600 ~/.config/mcp-publisher/dyrected.com.key.pem
   ```

2. Print the new DNS record value:

   ```bash
   echo "v=MCPv1; k=ed25519; p=$(openssl pkey -in ~/.config/mcp-publisher/dyrected.com.key.pem -pubout -outform DER | tail -c 32 | base64)"
   ```

3. In Cloudflare, add it as a `TXT` record on `dyrected.com` (name `@`), and remove the old `v=MCPv1` record. The old
   key stops working once its record is gone.
4. Save the new key in the password manager.

The registry is still in preview. If a command behaves differently from this page, check the registry's
[publishing quickstart](https://github.com/modelcontextprotocol/registry/blob/main/docs/modelcontextprotocol-io/quickstart.mdx).
