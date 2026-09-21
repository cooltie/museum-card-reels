import type { Metadata } from "next";
import Link from "next/link";
import { Jost } from "next/font/google";
import "./globals.css";

// Open-source stand-in for Futura while the CDN files load (see globals.css).
const jost = Jost({
  variable: "--font-jost",
  subsets: ["latin", "cyrillic"],
});

export const metadata: Metadata = {
  title: "Into stories",
  description: "Turn articles into carousel-ready cards",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${jost.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <header className="go-header">
          <Link href="/" className="go-logo">
            Into stories
          </Link>
        </header>
        {children}
      </body>
    </html>
  );
}
