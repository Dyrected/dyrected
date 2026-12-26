export default function HomePage() {
  return (
    <main>
      <section className="hero">
        <h1>Bread baked <em>this morning</em>, at your door by eight.</h1>
        <p>We are a two-oven bakery in Leeds. Order before 6pm and we bake it overnight. <a href="/about">Meet the bakers</a>.</p>
        <a className="button" href="https://orders.kettleandcrumb.example">Order for tomorrow</a>
        <img className="shot" src="/loaves.png" alt="Three sourdough loaves cooling on a rack" width="960" height="420" />
      </section>
      <section>
        <h2>Why people stay</h2>
        <div className="grid">
          <div className="card"><h3>Slow dough</h3><p>Every loaf proves for at least 18 hours.</p></div>
          <div className="card"><h3>Local flour</h3><p>Milled in Yorkshire, twelve miles from our ovens.</p></div>
          <div className="card"><h3>No waste</h3><p>We bake to order, so nothing sits on a shelf.</p></div>
        </div>
      </section>
    </main>
  );
}
