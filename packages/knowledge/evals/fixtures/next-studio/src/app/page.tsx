const plans = [
  { name: "Room", price: "£450", note: "one room", features: ["Home visit", "Layout plan", "Shopping list"], featured: false },
  { name: "Home", price: "£1,800", note: "up to four rooms", features: ["Everything in Room", "3D views", "Two revisions", "Supplier discounts"], featured: true },
  { name: "Advice", price: "£70", note: "per hour", features: ["Video call", "Written notes"], featured: false },
];

export default function HomePage() {
  return (
    <main>
      <section className="hero">
        <p className="eyebrow">Interior design in Bristol</p>
        <h1>Small homes that feel <em>twice the size</em>.</h1>
        <p>We plan light, storage and furniture for flats and terraces.</p>
        <p><a className="button" href="mailto:hello@fern.example">Book a free call</a> <a href="/#work">See our work</a></p>
      </section>

      <section className="logos" aria-label="Featured in">
        <span>Homes Weekly</span><span>The Bristol Post</span><span>Small Spaces</span>
      </section>

      <section className="split" id="rooms">
        <div>
          <h2>One room at a time</h2>
          <p>Start with the room that annoys you most. We leave you with a plan you can build over a weekend.</p>
          <ul><li>Measured drawings</li><li>A budget you agree first</li></ul>
        </div>
        <img src="/living.png" alt="A sage green living room with a low sofa" width="600" height="420" />
      </section>

      <section className="split reverse" id="homes">
        <div>
          <h2>Or the whole home</h2>
          <p>One plan for every room, so furniture and colour carry through. We manage <strong>deliveries and trades</strong>.</p>
          <p><a href="mailto:hello@fern.example">Ask about timelines</a></p>
        </div>
        <img src="/kitchen.png" alt="A warm kitchen with open shelves" width="600" height="420" />
      </section>

      <section id="work">
        <h2>Recent work</h2>
        <div className="gallery">
          <figure><img src="/living.png" alt="Living room in Clifton" width="600" height="420" /><figcaption>Clifton flat</figcaption></figure>
          <figure><img src="/kitchen.png" alt="Kitchen in Bedminster" width="600" height="420" /><figcaption>Bedminster terrace</figcaption></figure>
          <figure><img src="/bedroom.png" alt="Bedroom in Totterdown" width="600" height="420" /><figcaption>Totterdown bedroom</figcaption></figure>
          <figure><img src="/office.png" alt="Home office in Redland" width="600" height="420" /><figcaption>Redland office</figcaption></figure>
        </div>
      </section>

      <section id="pricing">
        <h2>Pricing</h2>
        <div className="grid">
          {plans.map((plan) => (
            <div key={plan.name} className={plan.featured ? "card featured" : "card"}>
              <h3>{plan.name}</h3>
              <p className="price">{plan.price} <small>{plan.note}</small></p>
              <ul>{plan.features.map((feature) => <li key={feature}>{feature}</li>)}</ul>
              <a className="button small" href="mailto:hello@fern.example">Choose {plan.name}</a>
            </div>
          ))}
        </div>
      </section>

      <section id="advice">
        <h2>What clients say</h2>
        <div className="grid two">
          <blockquote>"We stopped looking for a bigger flat."<cite>Priya Shah, Clifton</cite></blockquote>
          <blockquote>"Every cupboard finally has a job."<cite>Tom Okafor, Redland</cite></blockquote>
        </div>
      </section>

      <section id="faq">
        <h2>Questions</h2>
        <details><summary>Do you work outside Bristol?</summary><p>Yes, up to an hour away.</p></details>
        <details><summary>How long does a room take?</summary><p>About three weeks from the first visit.</p></details>
        <details><summary>Can I keep my furniture?</summary><p>Of course. We plan around what you love.</p></details>
      </section>

      <section className="cta">
        <h2>Ready when you are</h2>
        <a className="button" href="mailto:hello@fern.example">Book a free call</a>
      </section>
    </main>
  );
}
