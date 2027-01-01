/**
 * Every redirect the docs site serves. Next.js applies them in `dev` and `start`; the deployed site
 * is plain files, so scripts/prepare-static.mjs turns this same list into nginx rules.
 *
 * A source may end in `/:path+`, which matches everything under it. Nothing else is a pattern.
 */

/** Pages that moved or merged. Sources and destinations are relative to `/docs`. */
const MOVED_PAGES: Record<string, string> = {
  'start-here/choose-a-runtime': 'start-here/hosting-options',
  'start-here/cloud-vs-self-hosted': 'start-here/hosting-options',
  'model-content/content-rules/hooks': 'deployment-and-operations/server-runtime/hooks/overview',
  'model-content/content-rules/cloud-safe-hooks': 'model-content/content-rules/declarative-hooks',
  'model-content/content-rules/access-control/cloud': 'model-content/content-rules/access-control/named-policies',
}

/** The docs used to be served twice, under `/docs/cloud` and `/docs/self-hosted`. */
const RETIRED_PREFIXES = ['/docs/cloud', '/docs/self-hosted']

const RETIRED_LLMS_FILES: Record<string, string> = {
  '/llms-cloud.txt': '/llms.txt',
  '/llms-self-hosted.txt': '/llms.txt',
  '/llms-full-cloud.txt': '/llms-full.txt',
  '/llms-full-self-hosted.txt': '/llms-full.txt',
}

export const redirects = [
  ...Object.entries(MOVED_PAGES).flatMap(([from, to]) =>
    ['/docs', ...RETIRED_PREFIXES].map((prefix) => ({
      source: `${prefix}/${from}`,
      destination: `/docs/${to}`,
      permanent: true,
    })),
  ),
  ...RETIRED_PREFIXES.flatMap((prefix) => [
    { source: prefix, destination: '/docs', permanent: true },
    { source: `${prefix}/:path+`, destination: '/docs/:path+', permanent: true },
  ]),
  ...Object.entries(RETIRED_LLMS_FILES).map(([source, destination]) => ({
    source,
    destination,
    permanent: true,
  })),
  { source: '/docs', destination: '/docs/start-here/what-is-dyrected', permanent: false },
]
