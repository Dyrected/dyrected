# Adding Dyrected to an existing site

## Set up

If Dyrected is absent, let the CLI scaffold it. Its default mode asks questions, so pass the options:

```bash
npx dyrected init -y -f next -b cloud -p admin
npx dyrected init -y -f next -b self-hosted -d sqlite -s local -p admin
```

`-f` takes `next`, `nuxt`, `react` or `vue`. `-d` takes `sqlite`, `postgres`, `mysql` or `mongodb`. `-s` takes `local`, `s3`, `b2` or `cloudinary`. Choose from what the project already uses and where it is hosted. SQLite and local storage need a disk that survives redeploys, so they don't work on serverless hosts.

The command writes admin accounts and a media collection. Add the collections and globals the site needs. `--examples` adds sample Pages, Posts, Navigation and Site Settings; leave it off for a real site.

If the install fails, the command exits with an error and prints what to run. Run it before going on.

For a list that editors extend, such as tags, set `admin: { allowNewOptions: true }` on a top-level `select` or `multiSelect` instead of hard-coding every value. Visitors' reads leave out `createdBy`, `updatedBy` and `provider_metadata`.

<!-- GENERATED:INTEGRATION_CONTRACT:START -->
<!-- GENERATED:INTEGRATION_CONTRACT:END -->
