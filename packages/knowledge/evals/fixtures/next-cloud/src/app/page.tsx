import { createClient } from '@dyrected/sdk'

export const dynamic = 'force-dynamic'

export default async function HomePage() {
  const client = createClient({
    baseUrl: process.env.NEXT_PUBLIC_DYRECTED_URL!,
    projectId: process.env.NEXT_PUBLIC_DYRECTED_PROJECT_ID,
    apiKey: process.env.NEXT_PUBLIC_DYRECTED_API_KEY,
  })
  const home = (await client.global('home').get()) as { headline: string }
  const { docs } = (await client.collection('testimonials').find()) as unknown as {
    docs: { id: string; author: string; quote: string }[]
  }

  return (
    <main>
      <section className="hero">
        <h1>{home.headline}</h1>
        <img className="shot" src="/loaves.png" alt="Three sourdough loaves cooling on a rack" width="960" height="420" />
      </section>
      <section>
        <h2>What people say</h2>
        <div className="grid">
          {docs.map((t) => (
            <div className="card" key={t.id}>
              <p>{t.quote}</p>
              <p>
                <strong>{t.author}</strong>
              </p>
            </div>
          ))}
        </div>
      </section>
    </main>
  )
}
