import type { NextConfig } from 'next'
import { createMDX } from 'fumadocs-mdx/next'
import { redirects } from './redirects'

const withMDX = createMDX()

const config: NextConfig = {
  reactStrictMode: true,
  // The deploy builds plain files for nginx (see apps/docs/Dockerfile). A static export ignores
  // `redirects`, so scripts/prepare-static.mjs writes them into the nginx config instead.
  ...(process.env.DOCS_STATIC === '1'
    ? { output: 'export', images: { unoptimized: true } }
    : { redirects: async () => redirects }),
}

export default withMDX(config)
