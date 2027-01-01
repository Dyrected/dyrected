// Gets the static export in `out/` ready for nginx. Run after `DOCS_STATIC=1` build.
import { existsSync } from 'node:fs'
import { readdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { gzip } from 'node:zlib'
import { redirects } from '../redirects.ts'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const out = path.join(root, 'out')
const compress = promisify(gzip)

// The search route already gzips its own response, so it only needs the name nginx looks for.
const search = path.join(out, 'api/search')
// A second run would compress the emptied files over the good ones and leave a blank site.
if (existsSync(`${search}.gz`)) {
  console.error('out/ is already prepared. Delete apps/docs/out, then build again with DOCS_STATIC=1.')
  process.exit(1)
}
await rename(search, `${search}.gz`)
await writeFile(search, '')

// Compress once here so the server never has to. The original is left empty: nginx needs the name
// to exist, sends the `.gz` beside it, and unpacks it for the rare client that cannot.
const files = (await readdir(out, { recursive: true, withFileTypes: true }))
  .filter((entry) => entry.isFile() && /\.(html|txt|js|css|json|svg|md|xml)$/.test(entry.name))
  .map((entry) => path.join(entry.parentPath, entry.name))

for (let i = 0; i < files.length; i += 16) {
  await Promise.all(
    files.slice(i, i + 16).map(async (file) => {
      await writeFile(`${file}.gz`, await compress(await readFile(file)))
      await writeFile(file, '')
    }),
  )
}

const rules = redirects.map(({ source, destination, permanent }) => {
  const status = permanent ? 308 : 307
  if (!source.endsWith('/:path+')) {
    return `location = ${source} { return ${status} ${destination}$is_args$args; }`
  }

  // Captured from $request_uri, which is still percent-encoded and keeps the query string. nginx's
  // decoded path would let a request put a line break into the Location header.
  const prefix = source.replace(':path+', '')
  const target = destination.replace(':path+', '$1')
  return `location ~ ^${prefix}. { if ($request_uri ~ "^${prefix}(.+)$") { return ${status} ${target}; } }`
})
await writeFile(path.join(root, 'redirects.conf'), `${rules.join('\n')}\n`)

console.log(`Compressed ${files.length} files and wrote ${rules.length} redirects.`)
