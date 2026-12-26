# Adding Dyrected to an existing site

## Set up

If Dyrected is absent, let the CLI scaffold it. Its default mode asks questions, so pass the options:

```bash
npx dyrected init -y -f next -b cloud -p admin
npx dyrected init -y -f next -b self-hosted -d sqlite -s local -p admin
```

`-f` takes `next`, `nuxt`, `react` or `vue`. `-d` takes `sqlite`, `postgres`, `mysql` or `mongodb`. `-s` takes `local`, `s3`, `b2` or `cloudinary`. Choose from what the project already uses and where it is hosted. SQLite and local storage need a disk that survives redeploys, so they don't work on serverless hosts.

The command writes a starter content model. Replace it with one that matches the site; don't keep collections the site has no use for.

<!-- GENERATED:INTEGRATION_CONTRACT:START -->
<!-- GENERATED:INTEGRATION_CONTRACT:END -->
