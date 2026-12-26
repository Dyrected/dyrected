import type { ReactNode } from 'react'
import Image from 'next/image'
import { HomeLayout } from 'fumadocs-ui/layouts/home'

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <HomeLayout
      links={[
        { text: 'dyrected.com', url: 'https://www.dyrected.com', external: true },
        { text: 'Pricing', url: 'https://www.dyrected.com/pricing', external: true },
        { text: 'Log in', url: 'https://app.dyrected.com', external: true },
      ]}
      nav={{
        title: (
          <span className="flex items-center">
            <Image
              className="dark:hidden"
              src="/dyrected.svg"
              alt="Dyrected"
              width={110}
              height={28}
              priority
            />
            <Image
              className="hidden dark:block"
              src="/dyrected-dark.svg"
              alt="Dyrected"
              width={110}
              height={28}
              priority
            />
          </span>
        ),
      }}
    >
      <div className="relative flex min-h-screen flex-col overflow-x-clip">
        {children}
      </div>
    </HomeLayout>
  )
}
