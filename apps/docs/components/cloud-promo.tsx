'use client'

import { useEffect, useRef, useState } from 'react'

const BODY =
  'M82 62Q78 44 96 52L232 150Q248 164 228 168L178 174L206 232Q212 244 200 250L174 262Q162 267 156 255L130 196L96 232Q82 244 82 224Z'

/** The waving cursor from the www.dyrected.com blog advert. Decoration only. */
function Cursor() {
  return (
    <svg viewBox="20 36 250 282" aria-hidden="true">
      <g className="dx-cursor-limbs">
        <path d="M118 262l-10 44M168 250l14 52" />
        <path d="M92 196q-44 4-50-42" />
      </g>
      <path className="dx-cursor-body" d={BODY} />
      <g className="dx-cursor-face">
        <circle cx="118" cy="132" r="13" />
        <circle cx="156" cy="146" r="13" />
        <circle className="dx-cursor-pupil" cx="121" cy="134" r="6" />
        <circle className="dx-cursor-pupil" cx="159" cy="148" r="6" />
        <path d="M118 162q14 20 34 8" />
      </g>
    </svg>
  )
}

/** The Dyrected Cloud advert beside each page. It matches the one on the blog. */
export function CloudRailCard() {
  const ref = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)

  // The cursor only walks while the card can be seen.
  useEffect(() => {
    const element = ref.current
    if (!element) return
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  return (
    <div ref={ref} className="dx-promo" data-walking={visible}>
      <p className="dx-promo-title">Try Dyrected Cloud today</p>
      <p className="dx-promo-body">We host the database, files and admin. You keep building the site.</p>
      <div className="dx-promo-action">
        <a href="https://app.dyrected.com" target="_blank" rel="noreferrer">
          Start free
        </a>
        <span aria-hidden="true">
          <span className="dx-promo-tap" />
          <span className="dx-promo-walker">
            <Cursor />
          </span>
        </span>
      </div>
    </div>
  )
}
