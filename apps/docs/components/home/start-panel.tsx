'use client'

import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { CopyPromptButton } from '@/components/copy-prompt-button'

const INIT = 'npx dyrected init'
const SKILL = 'npx skills add dyrected/agent-skills@dyrected'

const TABS = [
  { key: 'terminal', label: 'Terminal' },
  { key: 'agent', label: 'AI agent' },
] as const

type TabKey = (typeof TABS)[number]['key']

function CopyCommand({ command }: { command: string }) {
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(timer)
  }, [copied])

  return (
    <div className="flex items-center justify-between gap-4">
      <code className="min-w-0 break-words">
        <span aria-hidden="true" className="select-none text-[#B6FF2E]">$ </span>
        {command}
      </code>
      <button
        type="button"
        className="dx-copy"
        aria-label={`Copy ${command}`}
        onClick={() => navigator.clipboard.writeText(command).then(() => setCopied(true))}
      >
        <span aria-live="polite">{copied ? 'Copied' : 'Copy'}</span>
      </button>
    </div>
  )
}

/** The two ways to start: run the CLI yourself, or hand setup to a coding agent. */
export function StartPanel() {
  const [tab, setTab] = useState<TabKey>('terminal')
  const tabs = useRef<Array<HTMLButtonElement | null>>([])

  function onKeyDown(event: KeyboardEvent) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    const next = tab === 'terminal' ? 'agent' : 'terminal'
    setTab(next)
    tabs.current[TABS.findIndex((item) => item.key === next)]?.focus()
  }

  return (
    <div className="dx-panel">
      <div role="tablist" aria-label="How to start" className="dx-tabs" onKeyDown={onKeyDown}>
        {TABS.map((item, index) => (
          <button
            key={item.key}
            ref={(element) => {
              tabs.current[index] = element
            }}
            type="button"
            role="tab"
            id={`start-tab-${item.key}`}
            aria-controls={`start-panel-${item.key}`}
            aria-selected={tab === item.key}
            tabIndex={tab === item.key ? 0 : -1}
            onClick={() => setTab(item.key)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Both panels share one cell, so switching tabs never moves the page. */}
      <div className="grid">
        <div
          role="tabpanel"
          id="start-panel-terminal"
          aria-labelledby="start-tab-terminal"
          className="dx-lines"
          data-hidden={tab !== 'terminal'}
        >
          <p># In your project (Node 22 or later)</p>
          <CopyCommand command={INIT} />
          <p># For Cloud, have your Project ID and publishable key ready</p>
        </div>
        <div
          role="tabpanel"
          id="start-panel-agent"
          aria-labelledby="start-tab-agent"
          className="dx-lines"
          data-hidden={tab !== 'agent'}
        >
          <p># Add the Dyrected skill to your coding agent</p>
          <CopyCommand command={SKILL} />
          <p># Or paste the full setup prompt instead</p>
          <div className="dx-prompt">
            <CopyPromptButton mode="cloud" />
          </div>
        </div>
      </div>
    </div>
  )
}
