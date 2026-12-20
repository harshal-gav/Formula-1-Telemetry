import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";
import { ProBanner } from "@/components/layout/pro-banner";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { StickyProCta } from "@/components/pro/sticky-pro-cta";
import { Analytics } from "@vercel/analytics/react";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

const CANONICAL_URL = "https://www.formula1telemetry.com";

export const metadata: Metadata = {
  metadataBase: new URL(CANONICAL_URL),
  title: {
    default: "2027 Formula 1 Telemetry | Live Timing, Traces & F1 Strategy",
    template: "%s | Formula 1 Telemetry",
  },
  description:
    "Live 2027 Formula 1 telemetry, 60fps 22-car track maps, 350kW Overtake & X-Mode traces, tyre degradation cliffs & AI race odds across all 24 F1 rounds.",
  keywords: [
    "Formula 1 telemetry",
    "F1 telemetry",
    "2027 F1 live timing",
    "F1 telemetry comparison",
    "2027 F1 standings",
    "2027 F1 race calendar",
    "F1 Pro telemetry",
    "F1 tyre degradation",
    "350kW Overtake Mode",
    "F1 X-Mode active aero",
    "Formula 1 speed traces",
  ],
  authors: [{ name: "Formula 1 Telemetry Analytics Team" }],
  creator: "Formula 1 Telemetry",
  publisher: "Formula 1 Telemetry",
  verification: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION
    ? { google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION }
    : undefined,
  alternates: {
    canonical: CANONICAL_URL,
    types: {
      "application/json": `${CANONICAL_URL}/api/feed/results`,
    },
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: CANONICAL_URL,
    title: "2027 Formula 1 Telemetry | Live Timing, Traces & F1 Strategy Pro",
    description:
      "Live 2027 F1 timing, 60fps 22-car GPS maps, 350kW Overtake & X-Mode traces, tyre degradation curves & AI odds across all 24 Grands Prix.",
    siteName: "Formula 1 Telemetry",
    images: [
      {
        url: `${CANONICAL_URL}/opengraph-image`,
        width: 1200,
        height: 630,
        alt: "2027 Formula 1 Telemetry Pro Pitwall Analytics",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "2027 Formula 1 Telemetry | Live Timing, Traces & F1 Strategy Pro",
    description:
      "Live 2027 F1 timing, 60fps GPS maps, 350kW Overtake & X-Mode traces, tyre cliffs & AI podium odds.",
    images: [`${CANONICAL_URL}/opengraph-image`],
  },
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/favicon.svg", type: "image/svg+xml" },
    ],
    apple: [{ url: "/apple-icon.svg", type: "image/svg+xml" }],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const organizationSchema = {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${CANONICAL_URL}/#organization`,
    name: "Formula 1 Telemetry",
    url: CANONICAL_URL,
    logo: `${CANONICAL_URL}/icon.svg`,
    email: "formula1telemetry@gmail.com",
    contactPoint: {
      "@type": "ContactPoint",
      email: "formula1telemetry@gmail.com",
      contactType: "customer support",
    },
    description:
      "Independent Formula 1 telemetry analytics platform delivering high-frequency speed traces, tyre degradation curves, and race strategy replays.",
    sameAs: [
      "https://github.com/formula1telemetry",
      "https://twitter.com/f1telemetry",
    ],
  };

  const websiteSchema = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${CANONICAL_URL}/#website`,
    url: CANONICAL_URL,
    name: "Formula 1 Telemetry",
    publisher: {
      "@id": `${CANONICAL_URL}/#organization`,
    },
    potentialAction: {
      "@type": "SearchAction",
      target: `${CANONICAL_URL}/drivers?q={search_term_string}`,
      "query-input": "required name=search_term_string",
    },
  };

  return (
    <html lang="en" className={`dark ${inter.variable}`}>
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationSchema) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteSchema) }}
        />
      </head>
      <body className={`${inter.className} min-h-screen flex flex-col bg-carbon-950 text-zinc-100 antialiased racing-grid-bg w-full max-w-full overflow-x-hidden`}>
        <Providers>
          <ProBanner />
          <Navbar />
          <main className="flex-1 flex flex-col w-full max-w-full overflow-x-hidden">{children}</main>
          <Footer />
          <StickyProCta />
        </Providers>
        <Analytics />
      </body>
    </html>
  );
}
