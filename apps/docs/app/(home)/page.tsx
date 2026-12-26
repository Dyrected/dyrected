import Link from 'fumadocs-core/link'
import { SearchButton } from '@/components/home/search-button'
import { StartPanel } from '@/components/home/start-panel'

const tasks = [
  {
    title: 'Choose what can be edited',
    body: 'Collections, globals, blocks and fields.',
    code: 'defineCollection',
    href: '/docs/model-content/concepts',
  },
  {
    title: 'Show content on your site',
    body: 'Read it with the typed SDK or REST.',
    code: 'client.collection',
    href: '/docs/deliver-content/sdk-api/overview',
  },
  {
    title: 'Set up the client’s admin',
    body: 'Branding, roles and views.',
    code: 'admin.branding',
    href: '/docs/editor-experience/overview',
  },
  {
    title: 'Preview before publishing',
    body: 'Drafts, live preview and click-to-edit.',
    code: 'useDyPath',
    href: '/docs/editor-experience/publishing/live-preview/overview',
  },
  {
    title: 'Add forms and email',
    body: 'Plugins for forms, SEO and notifications.',
    code: 'plugins: []',
    href: '/docs/deployment-and-operations/plugins-and-extensions/overview',
  },
  {
    title: 'Put it in production',
    body: 'Dyrected Cloud or your own server.',
    code: 'dyrected deploy',
    href: '/docs/deployment-and-operations/cloud/deployments',
  },
]

const stacks = [
  { label: 'Next.js', href: '/docs/guides/nextjs/overview' },
  { label: 'Nuxt', href: '/docs/guides/nuxt/overview' },
  { label: 'React', href: '/docs/guides/react/overview' },
  { label: 'Vue', href: '/docs/guides/vue/overview' },
]

export default function HomePage() {
  return (
    <div className="mx-auto w-full max-w-[1216px] px-6 pb-16 pt-12 md:px-8">
      <h1 className="dx-title">
        Let your client edit{' '}
        <span className="dx-editable">
          <span className="dx-tag" aria-hidden="true">headline</span>
          the site
        </span>{' '}
        you built.
      </h1>

      <div className="mt-7 grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,540px)] lg:gap-14">
        <div className="min-w-0">
          <p className="text-lg leading-relaxed">
            Add Dyrected to a Next.js, Nuxt, React or Vue project, choose what can be edited in
            TypeScript, and give your client an admin.
          </p>
          <p className="mt-3 text-sm">
            <a href="https://www.dyrected.com" className="dx-link">
              See it working on dyrected.com
            </a>
          </p>
          <div className="mt-5">
            <SearchButton />
          </div>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href="/docs/start-here/what-is-dyrected" className="dx-button">
              Start the guide
            </Link>
            <Link href="/docs/self-hosting/overview" className="dx-button dx-button-outline">
              Self-host instead
            </Link>
          </div>
        </div>
        <StartPanel />
      </div>

      <section aria-labelledby="tasks-heading" className="mt-14">
        <h2 id="tasks-heading" className="dx-heading">
          What do you want to do?
        </h2>
        <ul className="dx-tasks">
          {tasks.map((task) => (
            <li key={task.href}>
              <Link href={task.href}>
                <span className="text-base font-semibold">{task.title}</span>
                <span className="text-sm text-fd-muted-foreground">{task.body}</span>
                <code>{task.code}</code>
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-fd-muted-foreground">
          Controlling who can sign in? Read{' '}
          <Link href="/docs/deployment-and-operations/authentication/overview" className="dx-link">
            Authentication
          </Link>
          .
        </p>
      </section>

      <nav aria-label="Framework guides" className="mt-8 flex flex-wrap items-center gap-2.5 text-sm">
        <span className="text-fd-muted-foreground">Guides for</span>
        {stacks.map((stack) => (
          <Link key={stack.label} href={stack.href} className="dx-chip">
            {stack.label}
          </Link>
        ))}
      </nav>

      <footer className="mt-14 border-t pt-6 text-sm text-fd-muted-foreground">
        Source-available under BSL 1.1. Ask a question in{' '}
        <a href="https://github.com/Dyrected/dyrected/discussions" target="_blank" rel="noreferrer" className="dx-link">
          GitHub Discussions
        </a>{' '}
        or{' '}
        <a href="https://github.com/Dyrected/dyrected" target="_blank" rel="noreferrer" className="dx-link">
          read the code
        </a>
        .
      </footer>
    </div>
  )
}
