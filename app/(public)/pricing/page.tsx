import type { Metadata } from "next";
import Link from "next/link";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ProBadge } from "@/components/layout/pro-badge";
import { Check, Zap, ArrowRight, CheckCircle2, ShieldCheck } from "lucide-react";
import { SubscribeButton } from "@/components/pro/subscribe-button";
import { PricingAutoCheckout } from "@/components/pro/pricing-auto-checkout";
import { QuickAnswer } from "@/components/ui/quick-answer";
import { FAQAccordion } from "@/components/ui/faq-accordion";
import { PRO_SUITE_FEATURES } from "@/lib/pro-features";
import {
  SEASON_CONSTRUCTOR_COUNT,
  SEASON_DRIVER_COUNT,
  SEASON_SPRINT_ROUNDS,
  SEASON_TOTAL_ROUNDS,
  SEASON_YEAR,
} from "@/lib/season";

export const revalidate = 86400; // Static revalidation daily

const CANONICAL_URL = "https://www.formula1telemetry.com/pricing";

export const metadata: Metadata = {
  title: `${SEASON_YEAR} F1 Telemetry Pro Pricing | Plans from $9.99/mo`,
  description: `Unlock all 6 ${SEASON_YEAR} F1 Pro pitwall tools for $9.99/mo (~$0.42/GP) across 24 rounds + 10 Sprints: 60fps track map, 350kW Overtake traces, tyre cliffs & AI odds.`,
  alternates: {
    canonical: CANONICAL_URL,
  },
  openGraph: {
    title: `${SEASON_YEAR} F1 Telemetry Pro Pricing | Plans from $9.99/mo | Formula 1 Telemetry`,
    description: `All 6 ${SEASON_YEAR} Formula 1 telemetry and race strategy tools unlocked for $9.99/mo with instant access and 1-click cancellation.`,
    url: CANONICAL_URL,
    type: "website",
  },
};

const PRICING_FAQS = [
  {
    question: "How much does Formula 1 Telemetry Pro cost?",
    answer: `Formula 1 Telemetry Pro costs $9.99 per month (~$0.42 per ${SEASON_YEAR} Grand Prix across 24 races and 10 Sprint weekends) with no annual commitment or long-term contract. All 6 pitwall tools are included, and subscribers can cancel anytime with one click.`,
  },
  {
    question: "What is included in the Free Paddock tier?",
    answer:
      "The Free Paddock tier ($0 forever) includes the complete 24-round World Championship race calendar, official Grand Prix classifications, qualifying grids, constructor & driver comparisons, and championship standings.",
  },
  {
    question: "How does payment and billing work?",
    answer:
      "Payments are securely processed via encrypted Stripe / Dodo Payments checkout supporting credit cards, Apple Pay, and Google Pay. Billing occurs monthly on your anniversary date, and invoices are generated automatically.",
  },
  {
    question: "How do I cancel my subscription?",
    answer:
      "You can cancel your subscription at any time with a single click in your Account settings. Upon cancellation, your Pro access remains active until the end of your prepaid monthly billing cycle.",
  },
  {
    question: "How does subscription cancellation work?",
    answer:
      "You can cancel your $9.99/month Pro subscription anytime in one click through the Cancellation Policy page with zero fees to stop future monthly renewals. Once billed, prior charges carry no refunds and Pro access stays active through the end of your current billing cycle.",
  },
];

export default function PricingPage() {
  const productSchema = {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${CANONICAL_URL}/#product`,
    name: "Formula 1 Telemetry Pro Membership",
    description:
      "High-resolution Formula 1 car telemetry traces, tyre degradation modeling, session replays, and predictive race outcomes.",
    brand: {
      "@type": "Brand",
      name: "Formula 1 Telemetry",
    },
    offers: [
      {
        "@type": "Offer",
        name: "Free Paddock Pass",
        price: "0",
        priceCurrency: "USD",
        priceValidUntil: "2027-12-31",
        availability: "https://schema.org/InStock",
        url: CANONICAL_URL,
        description: "Official 24-round calendar, driver & constructor standings, teams, comparisons, and race classifications.",
      },
      {
        "@type": "Offer",
        name: `${SEASON_YEAR} Pro Monthly Subscription`,
        price: "9.99",
        priceCurrency: "USD",
        priceValidUntil: `${SEASON_YEAR}-12-31`,
        availability: "https://schema.org/InStock",
        url: CANONICAL_URL,
        billingDuration: "P1M",
        description: `All 6 ${SEASON_YEAR} pitwall tools across 24 Grands Prix + 10 Sprints: 60fps Live Timing Map, dual-car 350kW Overtake/X-Mode ECU overlays, lap charts, tyre degradation simulator, 4x session replays, and Monte Carlo outcome predictor.`,
      },
    ],
  };

  const breadcrumbsSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: "https://www.formula1telemetry.com",
      },
      {
        "@type": "ListItem",
        position: 2,
        name: "Pricing",
        item: CANONICAL_URL,
      },
    ],
  };

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: PRICING_FAQS.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.answer,
      },
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(productSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbsSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />

      <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-10 sm:space-y-12 overflow-x-hidden">
        {/* Breadcrumb nav */}
        <nav aria-label="Breadcrumb" className="text-xs font-mono text-zinc-500 flex items-center gap-2">
          <Link href="/" className="hover:text-zinc-300 transition-colors">Home</Link>
          <span>/</span>
          <span className="text-zinc-200">Pricing</span>
        </nav>

        {/* Auto-checkout handoff when returning from Login / Signup */}
        <PricingAutoCheckout />

        {/* Header */}
        <header className="text-center space-y-4 max-w-3xl mx-auto">
          <div className="inline-flex flex-wrap items-center justify-center gap-2 px-3.5 py-1 rounded-full bg-racing-red/15 border border-racing-red/40 text-[11px] font-mono text-white font-semibold">
            <Zap className="w-3.5 h-3.5 text-racing-red fill-racing-red" />
            <span>{SEASON_YEAR} SEASON PASS • {SEASON_TOTAL_ROUNDS} RACES + {SEASON_SPRINT_ROUNDS} SPRINTS</span>
          </div>

          <h1 className="text-2xl sm:text-5xl font-black text-white tracking-tight uppercase leading-[1.08] sm:leading-[1.05] break-words">
            Own Every {SEASON_YEAR} Grand Prix From The Pitwall
          </h1>

          <QuickAnswer
            question="How much does Formula 1 telemetry cost?"
            answer={`Formula 1 Telemetry offers a 100% free Paddock tier with full ${SEASON_YEAR} race schedules and standings tables, alongside Pro Analytics at $9.99/month. Pro unlocks all 6 pitwall tools across all ${SEASON_TOTAL_ROUNDS} races and ${SEASON_SPRINT_ROUNDS} Sprints with zero lock-in contracts and 1-click cancellation.`}
          />

          <p className="text-xs sm:text-sm text-zinc-300 max-w-2xl mx-auto">
            Broadcast graphics only show lap times. Unlock live 60fps GPS maps across all {SEASON_DRIVER_COUNT} drivers and {SEASON_CONSTRUCTOR_COUNT} teams, 350kW Overtake overrides, X-Mode aero deltas, tyre cliffs, and AI podium probabilities for less than <strong className="text-amber-300">$0.42 per Grand Prix</strong>.
          </p>
        </header>

        {/* Pricing Cards: Pro prioritized first on mobile */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-4xl mx-auto items-stretch">
          {/* FREE TIER - Hidden on mobile so users see Pro directly */}
          <Card className="hidden md:flex border-zinc-800 bg-carbon-900/80 flex-col justify-between">
            <div>
              <CardHeader>
                <div className="flex justify-between items-center">
                  <CardTitle className="text-xl font-bold text-white">Free Paddock</CardTitle>
                  <Badge variant="outline" className="text-xs font-mono">FOREVER FREE</Badge>
                </div>
                <CardDescription className="text-xs text-zinc-400">
                  Core {SEASON_YEAR} calendar, race classifications, and championship tables.
                </CardDescription>
                <div className="pt-4">
                  <span className="text-4xl font-black text-white">$0</span>
                  <span className="text-zinc-500 font-mono text-xs"> / month</span>
                </div>
              </CardHeader>

              <CardContent className="space-y-3 text-xs">
                <div className="font-semibold text-zinc-300">Included features:</div>
                <ul className="space-y-2.5 text-zinc-400">
                  <li className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                    {SEASON_YEAR} {SEASON_TOTAL_ROUNDS}-Race Calendar &amp; Circuit Maps
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                    Official Race Classifications &amp; Grid Formations
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                    Driver &amp; Constructor Championship Tables
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                    Circuit Telemetry Benchmarks &amp; Turn Maps
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                    Basic Driver Profiles &amp; Career Stats
                  </li>
                </ul>
              </CardContent>
            </div>

            <CardFooter className="pt-6">
              <Link href="/races" className="w-full">
                <Button variant="outline" className="w-full text-xs font-semibold">
                  Access Free Calendar &amp; Standings
                </Button>
              </Link>
            </CardFooter>
          </Card>

          {/* PRO TIER */}
          <Card className="border-racing-red/70 bg-gradient-to-b from-carbon-900 via-zinc-950 to-carbon-950 flex flex-col justify-between relative pro-card-glow w-full">
            <div className="absolute -top-3 right-6">
              <ProBadge className="py-1 px-3 text-xs" />
            </div>

            <div>
              <CardHeader>
                <div className="flex flex-wrap justify-between items-center gap-2">
                  <CardTitle className="text-xl font-extrabold text-white flex items-center gap-1.5">
                    {SEASON_YEAR} Pro Analytics <Zap className="w-4 h-4 text-amber-400 fill-amber-400 shrink-0" />
                  </CardTitle>
                  <Badge variant="racing" className="text-xs font-mono">BEST CONVERSION PICK</Badge>
                </div>
                <CardDescription className="text-xs text-zinc-300">
                  Full {SEASON_YEAR} pitwall suite: 60fps map, ECU telemetry traces, tyre cliffs &amp; AI odds.
                </CardDescription>
                <div className="pt-4 flex items-baseline gap-2 flex-wrap">
                  <span className="text-4xl sm:text-5xl font-black text-white">$9.99</span>
                  <span className="text-zinc-300 font-mono text-xs">/ month</span>
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/40 text-emerald-300">
                    ~${(9.99 / SEASON_TOTAL_ROUNDS).toFixed(2)} / {SEASON_YEAR} GP
                  </span>
                </div>
                <p className="text-[11px] font-mono text-zinc-400 pt-1">
                  Covers all 24 rounds + 10 Sprint weekends • Cancel anytime
                </p>
              </CardHeader>

              <CardContent className="space-y-3 text-xs">
                <div className="font-semibold text-zinc-200">Everything in Free, plus all 6 Pro Tools:</div>
                <ul className="space-y-2.5 text-zinc-200">
                  <li className="flex items-center gap-2 font-medium">
                    <Check className="w-4 h-4 text-amber-400 shrink-0" />
                    Real-Time SSE Live Timing &amp; 60fps 22-Car GPS Tracker
                  </li>
                  <li className="flex items-center gap-2 font-medium">
                    <Check className="w-4 h-4 text-amber-400 shrink-0" />
                    24 Mini-Sectors, FIA Race Control &amp; Driver Team Radio
                  </li>
                  <li className="flex items-center gap-2 font-medium">
                    <Check className="w-4 h-4 text-amber-400 shrink-0" />
                    Dual-Car ECU Traces (350kW Overtake, X-Mode Aero, Brake/Throttle)
                  </li>
                  <li className="flex items-center gap-2 font-medium">
                    <Check className="w-4 h-4 text-amber-400 shrink-0" />
                    Lap Pace Consistency &amp; Outlier-Filtered Sector Medians
                  </li>
                  <li className="flex items-center gap-2 font-medium">
                    <Check className="w-4 h-4 text-amber-400 shrink-0" />
                    Tyre Stint Degradation Curves &amp; Undercut Pit Window Engine
                  </li>
                  <li className="flex items-center gap-2 font-medium">
                    <Check className="w-4 h-4 text-amber-400 shrink-0" />
                    Interactive 4x Session Replay Tower &amp; Monte Carlo Predictor
                  </li>
                </ul>
              </CardContent>
            </div>

            <CardFooter className="pt-6 flex-col gap-3">
              <SubscribeButton size="lg" text={`Unlock ${SEASON_YEAR} Pro Pass — $9.99/mo`} />
              <div className="flex flex-wrap items-center justify-center gap-3 text-[11px] font-mono text-zinc-400">
                <span className="flex items-center gap-1 text-emerald-400">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Instant Access • Cancel Anytime
                </span>
                <span>•</span>
                <span>Apple Pay / Google Pay / Card</span>
              </div>
            </CardFooter>
          </Card>
        </div>

        {/* High-Conversion 2027 Value Comparison Strip */}
        <section aria-label={`Why Upgrade for the ${SEASON_YEAR} F1 Season`} className="rounded-2xl border border-racing-red/40 bg-carbon-900/90 p-6 sm:p-8 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1 max-w-2xl">
              <span className="text-[11px] font-mono uppercase tracking-widest text-racing-red font-bold">
                BUILT FOR THE {SEASON_YEAR} REGULATION SHIFT
              </span>
              <h2 className="text-xl sm:text-2xl font-black text-white">
                Why Fans Upgrade Before Lights Out in Bahrain
              </h2>
              <p className="text-xs sm:text-sm text-zinc-300">
                With {SEASON_YEAR}&apos;s 58/42 hybrid powertrains, 350kW Overtake overrides, X-Mode active aerodynamics, {SEASON_CONSTRUCTOR_COUNT} constructors (Audi &amp; Cadillac), and {SEASON_SPRINT_ROUNDS} Sprint weekends, raw TV timing doesn&apos;t explain who actually has race pace.
              </p>
            </div>
            <div className="w-full md:w-auto md:min-w-[260px] shrink-0">
              <SubscribeButton size="lg" text="Start Pro Pass ($9.99/mo)" />
            </div>
          </div>
        </section>

        {/* Complete 6-Tool Pro Breakdown */}
        <section id="pro-suite" className="space-y-6 pt-4">
          <div className="text-center space-y-2 max-w-2xl mx-auto">
            <Badge variant="outline" className="text-xs font-mono">INSIDE PRO ANALYTICS</Badge>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Every Tool Unlocked With Your $9.99/mo Subscription
            </h2>
            <p className="text-xs text-zinc-400">
              One flat subscription unlocks all six engineering telemetry suites across every 2027 Grand Prix weekend.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {PRO_SUITE_FEATURES.map((feat) => (
              <Card key={feat.id} className="border-zinc-800 bg-carbon-900/90 flex flex-col justify-between">
                <CardContent className="p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-[10px] font-mono font-bold uppercase ${feat.accentColor}`}>
                      {feat.badge}
                    </span>
                    <ProBadge />
                  </div>
                  <h3 className="text-base font-bold text-white">{feat.title}</h3>
                  <p className="text-xs text-zinc-400 leading-relaxed">{feat.tagline}</p>
                  <ul className="space-y-1 text-[11px] font-mono text-zinc-300 pt-2 border-t border-zinc-800/80">
                    {feat.benefits.map((b) => (
                      <li key={b} className="flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                  <Link href={feat.href} className="block pt-1">
                    <Button variant="ghost" size="sm" className="w-full justify-between text-xs font-mono text-zinc-300 hover:text-white px-0">
                      <span>Preview {feat.shortTitle}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        {/* Support Notice */}
        <p className="text-center text-xs text-zinc-400 font-mono">
          For any billing or payment support queries, contact{" "}
          <a
            href="mailto:formula1telemetry@gmail.com"
            className="text-white hover:text-racing-red underline transition-colors"
          >
            formula1telemetry@gmail.com
          </a>
          .
        </p>

        {/* Compact, Crawlable FAQ Accordion */}
        <FAQAccordion
          items={PRICING_FAQS}
          title="Subscription & Billing FAQ"
          subtitle="Everything you need to know about encrypted payments, billing cycles, and self-service cancellation."
          className="pt-6"
        />
      </div>
    </>
  );
}
