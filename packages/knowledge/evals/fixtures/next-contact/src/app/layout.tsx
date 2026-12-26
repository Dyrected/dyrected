import "./globals.css";

export const metadata = { title: "Kettle & Crumb", description: "Bread baked overnight in Leeds." };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header>
      <strong>Kettle &amp; Crumb</strong>
      <nav><a href="/">Home</a><a href="/about">About</a></nav>
    </header>
        {children}
        <footer>12 Mill Lane, Leeds · hello@kettleandcrumb.example</footer>
      </body>
    </html>
  );
}
