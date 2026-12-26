import { createClient } from '@dyrected/sdk'
import { notFound } from 'next/navigation'

type Section = { id?: string; blockType: string; heading?: string; intro?: string; photo?: string }

export default async function PageView({ slug }: { slug: string }) {
  const client = createClient({ baseUrl: process.env.NEXT_PUBLIC_DYRECTED_URL! })
  const { docs } = (await client.collection('pages').find({ where: { slug: { equals: slug } }, limit: 1 })) as unknown as {
    docs: { layout?: Section[] }[]
  }
  if (!docs[0]) notFound()

  return (
    <main>
      {docs[0].layout?.map((section, index) => (
        <section className="hero" key={section.id ?? index}>
          <h1>{section.heading}</h1>
          <p>{section.intro}</p>
          {section.photo ? <img className="shot" src={section.photo} alt="" width="960" height="420" /> : null}
        </section>
      ))}
    </main>
  )
}
