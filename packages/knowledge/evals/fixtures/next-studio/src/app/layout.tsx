import "./globals.css";

export const metadata = { title: "Fern Studio", description: "Interior design for small homes." };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header>
          <strong className="logo">Fern<span>.</span></strong>
          <nav>
            <a href="/">Home</a>
            <div className="menu">
              <button type="button">Services</button>
              <ul>
                <li><a href="/#rooms">Single rooms</a></li>
                <li><a href="/#homes">Whole homes</a></li>
                <li><a href="/#advice">Advice by the hour</a></li>
              </ul>
            </div>
            <a href="/#pricing">Pricing</a>
            <a className="button small" href="mailto:hello@fern.example">Book a call</a>
          </nav>
        </header>
        {children}
        <footer>
          <div><strong>Fern Studio</strong><p>4 Canal Street, Bristol</p></div>
          <div><h4>Studio</h4><a href="/#work">Our work</a><a href="/#faq">Questions</a></div>
          <div><h4>Contact</h4><a href="mailto:hello@fern.example">hello@fern.example</a><a href="tel:+441170000000">0117 000 0000</a></div>
        </footer>
      </body>
    </html>
  );
}
