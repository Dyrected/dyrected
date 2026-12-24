import { InstallCommand } from '@/components/install-command'
import { CopyPromptButton } from '@/components/copy-prompt-button'
import { NextLogo, NuxtLogo, ReactLogo, VueLogo } from '@/components/framework-logos'

const heroWords = ['Let', 'your', 'client', 'edit', 'the', 'site', 'you', 'built.']

const stacks = [
  {
    label: 'Next.js',
    href: '/docs/guides/nextjs/overview',
    logo: <NextLogo size={18} />,
  },
  {
    label: 'Nuxt',
    href: '/docs/guides/nuxt/overview',
    logo: <NuxtLogo size={18} />,
  },
  {
    label: 'React',
    href: '/docs/guides/react/overview',
    logo: <ReactLogo size={18} />,
  },
  {
    label: 'Vue',
    href: '/docs/guides/vue/overview',
    logo: <VueLogo size={18} />,
  },
]

const tasks = [
  {
    intent: 'Choose what my client can edit',
    label: 'Core concepts',
    href: '/docs/model-content/concepts',
  },
  {
    intent: 'Read and write content from my app',
    label: 'Managing data',
    href: '/docs/deliver-content/sdk-api/overview',
  },
  {
    intent: 'Set up the client\u2019s dashboard',
    label: 'Admin panel',
    href: '/docs/editor-experience/overview',
  },
  {
    intent: 'Control who can sign in',
    label: 'Authentication',
    href: '/docs/deployment-and-operations/authentication/overview',
  },
  {
    intent: 'Show changes before publishing',
    label: 'Live preview',
    href: '/docs/editor-experience/publishing/live-preview/overview',
  },
  {
    intent: 'Put it in production',
    label: 'Deployment',
    href: '/docs/deployment-and-operations/cloud/deployments',
  },
]

export default function HomePage() {
  return (
    <main className="flex w-full flex-1 flex-col">
      {/* Night band: Hero + Get started path */}
      <section className="uv-night-band w-full">
        <div className="mx-auto grid w-full max-w-5xl grid-cols-1 items-start gap-12 px-6 py-16 md:px-10 md:py-24 lg:grid-cols-12 lg:gap-12">
          <div className="min-w-0 lg:col-span-7 lg:pt-2">
            <h1 className="uv-hero-title text-4xl font-medium tracking-tight sm:text-5xl lg:text-[3.75rem]">
              {heroWords.map((word, index) => (
                <span key={`${word}-${index}`}>
                  <span className="uv-wm">
                    <span
                      className="uv-w"
                      style={{ animationDelay: `${index * 55}ms` }}
                    >
                      {word}
                    </span>
                  </span>
                  {index < heroWords.length - 1 ? ' ' : ''}
                </span>
              ))}
            </h1>
            <p className="uv-hero-lead mt-6 max-w-[54ch] text-base leading-relaxed sm:text-lg">
              Add Dyrected to a Next.js, Nuxt, React or Vue project, choose what can be edited, and
              give your client an admin. Run it on Dyrected Cloud or host it yourself.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <a
                href="/docs/start-here/what-is-dyrected"
                className="uv-pill-primary inline-flex min-h-[48px] items-center justify-center rounded-full px-7 text-sm font-semibold"
              >
                Start the guide
              </a>
              <a
                href="/docs/self-hosting/overview"
                className="uv-pill-secondary inline-flex min-h-[48px] items-center justify-center rounded-full px-7 text-sm font-medium"
              >
                Self-host instead
              </a>
            </div>
          </div>

          {/* Get started well — stepped surface inside the night band */}
          <section
            aria-labelledby="get-started-heading"
            className="uv-start-well uv-well-enter min-w-0 rounded-2xl p-6 sm:p-7 lg:col-span-5"
          >
            <div className="flex flex-col gap-5">
              <div>
                <h2 id="get-started-heading" className="uv-well-heading text-xl font-medium">
                  Get started
                </h2>
                <p className="uv-well-muted mt-1 text-sm">
                  Run one command in your project.
                </p>
              </div>

              <div className="uv-install-scope">
                <InstallCommand />
              </div>

              <p className="uv-well-muted text-sm leading-relaxed">
                You need Node 22 or later. For Cloud, have your Project ID and publishable key ready.
              </p>

              <div className="uv-well-divider flex flex-col gap-3 border-t pt-4">
                <p className="uv-well-copy text-sm leading-relaxed">
                  Using Claude Code or Cursor? Copy the setup prompt instead.
                </p>
                <div className="uv-prompt-scope flex items-center">
                  <CopyPromptButton mode="cloud" />
                </div>
              </div>
            </div>
          </section>
        </div>
      </section>

      {/* Lavender band: Pick your stack + Find what you need + Footer */}
      <section className="uv-lavender-band uv-lav-enter w-full flex-1">
        <div className="mx-auto flex w-full max-w-5xl flex-col px-6 pb-16 pt-12 md:px-10 md:pt-14">
          {/* Pick your stack */}
          <div className="uv-band-rule flex flex-col gap-4 border-b pb-8 sm:flex-row sm:items-center sm:justify-between">
            <p className="uv-band-muted text-sm font-medium">
              Then pick your stack:
            </p>
            <nav aria-label="Framework guides" className="grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap">
              {stacks.map((stack) => (
                <a
                  key={stack.label}
                  href={stack.href}
                  className="uv-stack-pill inline-flex items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-medium sm:justify-start"
                >
                  <span className="inline-flex shrink-0 items-center" aria-hidden="true">
                    {stack.logo}
                  </span>
                  <span>{stack.label}</span>
                </a>
              ))}
            </nav>
          </div>

          {/* Find what you need */}
          <section aria-labelledby="find-heading" className="mt-12">
            <h2 id="find-heading" className="uv-band-heading text-2xl font-medium tracking-tight sm:text-3xl">
              Find what you need
            </h2>
            <div className="mt-6 overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="uv-band-rule border-b">
                    <th scope="col" className="uv-band-muted py-3 pr-6 text-sm font-medium">
                      I want to
                    </th>
                    <th scope="col" className="uv-band-muted py-3 text-sm font-medium">
                      Read
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {tasks.map((task) => (
                    <tr key={task.href} className="uv-task-row border-b">
                      <td className="uv-band-ink py-4 pr-6 text-base">
                        {task.intent}
                      </td>
                      <td className="whitespace-nowrap py-4 text-base font-medium">
                        <a href={task.href} className="uv-link">
                          {task.label}
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Footer note */}
          <footer className="mt-14 pt-6">
            <p className="uv-band-muted text-sm leading-relaxed">
              Source-available under BSL 1.1. Ask a question in{' '}
              <a
                href="https://github.com/Dyrected/dyrected/discussions"
                target="_blank"
                rel="noreferrer"
                className="uv-link font-medium"
              >
                GitHub Discussions
              </a>{' '}
              or{' '}
              <a
                href="https://github.com/Dyrected/dyrected"
                target="_blank"
                rel="noreferrer"
                className="uv-link font-medium"
              >
                read the code
              </a>
              .
            </p>
          </footer>
        </div>
      </section>
    </main>
  )
}
