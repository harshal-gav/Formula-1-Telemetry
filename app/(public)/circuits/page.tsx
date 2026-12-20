import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { MapPin, ChevronRight, Activity, Timer, ArrowRight } from "lucide-react";
import { QuickAnswer } from "@/components/ui/quick-answer";
import { FAQAccordion } from "@/components/ui/faq-accordion";
import { ProMarketingCard } from "@/components/pro/pro-marketing-card";
import { GRAND_PRIX_LIST } from "@/lib/grand-prix";
import { SEASON_TOTAL_ROUNDS, SEASON_YEAR } from "@/lib/season";

export const revalidate = 86400; // Static revalidation daily

const CANONICAL_URL = "https://www.formula1telemetry.com/circuits";

export const metadata: Metadata = {
  title: `${SEASON_YEAR} F1 Circuits & Track Telemetry`,
  description: `Explore all ${SEASON_TOTAL_ROUNDS} ${SEASON_YEAR} Formula 1 Grand Prix circuits including Portimão and Istanbul Park. Track lengths, turn counts, active aero corridors, speed traps, and lap records.`,
  alternates: {
    canonical: CANONICAL_URL,
  },
  openGraph: {
    title: `${SEASON_YEAR} F1 Circuits & Track Telemetry Benchmarks | F1 Telemetry`,
    description: `Comprehensive telemetry specs, speed traps, and lap records across all ${SEASON_TOTAL_ROUNDS} World Championship circuits.`,
    url: CANONICAL_URL,
    type: "website",
  },
};

const CIRCUITS_FAQS = [
  {
    question: `What is the longest circuit on the ${SEASON_YEAR} F1 calendar?`,
    answer: `Circuit de Spa-Francorchamps in Belgium (Round 12) is the longest track on the ${SEASON_YEAR} calendar, measuring 7,004 meters with 19 turns and extreme elevation changes through Eau Rouge and Raidillon.`,
  },
  {
    question: `What is the shortest track on the ${SEASON_YEAR} F1 calendar?`,
    answer:
      "Circuit de Monaco (Round 8) is the shortest circuit at 3,337 meters, featuring 19 low-speed corners, zero straights over 600m, and the lowest top speed trap of the season at 292.5 km/h.",
  },
  {
    question: "Which F1 circuit has the highest top speed trap?",
    answer:
      "Autodromo Nazionale Monza (Round 14) and Autódromo Hermanos Rodríguez (Round 20) lead terminal velocity benchmarks, with low-drag active aero runs exceeding 354 km/h.",
  },
  {
    question: "How do active aero X-Mode corridors impact circuit telemetry?",
    answer:
      "Switching front and rear active aerodynamic elements to low-drag X-Mode on straightline corridors slashes aerodynamic drag across all 22 cars, yielding major acceleration gains alongside 350kW Overtake Mode electrical deployment.",
  },
];

export default function CircuitsDirectoryPage() {
  const circuits = GRAND_PRIX_LIST;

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
        name: "Circuits",
        item: CANONICAL_URL,
      },
    ],
  };

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: CIRCUITS_FAQS.map((faq) => ({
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
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbsSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />

      <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8 sm:space-y-10 overflow-x-hidden">
        {/* Breadcrumb nav */}
        <nav aria-label="Breadcrumb" className="text-xs font-mono text-zinc-500 flex items-center gap-2">
          <Link href="/" className="hover:text-zinc-300 transition-colors">Home</Link>
          <span>/</span>
          <span className="text-zinc-200">Circuits</span>
        </nav>

        {/* Page Header */}
        <header className="space-y-3">
          <div className="flex items-center gap-2">
            <Badge variant="racing" className="text-xs">CIRCUIT ARCHITECTURE</Badge>
            <span className="text-xs font-mono text-zinc-500">
              {SEASON_TOTAL_ROUNDS} CHAMPIONSHIP VENUES
            </span>
          </div>
          <h1 className="text-2xl sm:text-4xl lg:text-5xl font-black text-white tracking-tight uppercase flex items-start sm:items-center gap-2.5 sm:gap-3 min-w-0">
            <MapPin className="w-7 h-7 sm:w-10 sm:h-10 text-racing-red shrink-0 mt-0.5 sm:mt-0" />
            <span className="min-w-0 break-words">{SEASON_YEAR} Formula 1 Circuits &amp; Track Telemetry</span>
          </h1>

          <QuickAnswer
            question={`What are the ${SEASON_YEAR} Formula 1 circuits?`}
            answer={`The ${SEASON_YEAR} championship spans ${SEASON_TOTAL_ROUNDS} racing circuits, opening in Bahrain and Saudi Arabia, featuring returning venues Portimão (Round 9) and Istanbul Park (Round 17), alongside high-speed power temples like Monza (354.2 km/h) and street circuits like Monaco, Madring, and Las Vegas.`}
          />

          <p className="text-xs sm:text-sm text-zinc-400 max-w-2xl">
            Technical telemetry profiles, circuit geometries, heavy braking zones, and official all-time lap records across all {SEASON_TOTAL_ROUNDS} Grand Prix tracks.
          </p>
        </header>

        {/* 24 Circuits Grid */}
        <section aria-label={`${SEASON_YEAR} Formula 1 Circuits`} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {circuits.filter((c) => c.round > 0).map((c) => (
            <article key={c.id}>
              <Link href={`/circuits/${c.id}`} prefetch={false}>
                <Card className="hover:border-zinc-700 transition-all hover:-translate-y-1 bg-carbon-900/90 group h-full">
                  <CardContent className="p-5 flex flex-col justify-between h-full space-y-4">
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-zinc-500">
                          ROUND {c.round}
                        </span>
                        <Badge variant="outline" className="text-[10px] font-mono">
                          {c.country}
                        </Badge>
                      </div>
                      <ChevronRight className="w-4 h-4 text-zinc-600 group-hover:text-white transition-colors" />
                    </div>

                    <div>
                      <h2 className="font-extrabold text-lg text-white group-hover:text-racing-red transition-colors tracking-tight">
                        {c.circuitName}
                      </h2>
                      <p className="text-xs text-zinc-400 mt-0.5">
                        {c.name}
                      </p>
                    </div>

                    <div className="space-y-1.5 pt-3 border-t border-zinc-800/80 text-xs font-mono text-zinc-400">
                      <div className="flex justify-between">
                        <span className="text-zinc-500">Track Length:</span>
                        <span className="text-zinc-200">{c.lapDistanceMeters.toLocaleString()}m</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-zinc-500">Corners:</span>
                        <span className="text-zinc-200">{c.turns} Turns ({c.drsZones} DRS)</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-zinc-500">Top Speed Trap:</span>
                        <span className="text-amber-400 font-bold">{c.topSpeedTrapKmH} km/h</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-zinc-500">Full Throttle:</span>
                        <span className="text-racing-red font-semibold">{c.fullThrottlePercent}%</span>
                      </div>
                    </div>

                    <div className="pt-2 flex items-center justify-between text-xs font-mono text-racing-cyan">
                      <span className="flex items-center gap-1">
                        <Timer className="w-3.5 h-3.5" />
                        <span>Lap Record:</span>
                      </span>
                      <span className="text-white font-bold">{c.lapRecord.time}</span>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            </article>
          ))}
        </section>

        {/* Pro Marketing Card */}
        <ProMarketingCard
          title="Analyze High-Frequency Circuit Telemetry Traces"
          subtitle={`Pro subscribers can inspect speed traps, braking deceleration points, and full throttle sectors for all ${SEASON_TOTAL_ROUNDS} circuits for $9.99/mo.`}
          contextTag="CIRCUIT TELEMETRY BENCHMARKS"
        />

        {/* Compact, Crawlable FAQ Accordion */}
        <FAQAccordion
          items={CIRCUITS_FAQS}
          title="Circuit Architecture & Telemetry FAQ"
          subtitle="Technical answers regarding circuit telemetry, top speed traps, and track records."
          className="pt-6 border-t border-zinc-800/80"
        />
      </div>
    </>
  );
}

