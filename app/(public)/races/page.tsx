import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Calendar } from "lucide-react";
import { QuickAnswer } from "@/components/ui/quick-answer";
import { FAQAccordion } from "@/components/ui/faq-accordion";
import { ProMarketingCard } from "@/components/pro/pro-marketing-card";
import { LiveRacesGrid } from "@/components/racing/live-races-grid";
import { getSeasonRacesEnriched } from "@/lib/api/f1-live-server";
import { SEASON_SPRINT_ROUNDS, SEASON_TOTAL_ROUNDS, SEASON_YEAR } from "@/lib/season";

export const revalidate = 300; // ISR 5 mins + client live sync

const CANONICAL_URL = "https://www.formula1telemetry.com/races";

export const metadata: Metadata = {
  title: `${SEASON_YEAR} F1 Race Calendar & Results`,
  description: `Explore the complete ${SEASON_YEAR} Formula 1 race schedule, Grand Prix dates, 10 Sprint weekends, circuit specifications, telemetry overviews, and round results for all ${SEASON_TOTAL_ROUNDS} rounds.`,
  alternates: {
    canonical: CANONICAL_URL,
  },
  openGraph: {
    title: `${SEASON_YEAR} F1 Race Calendar & Results | Formula 1 Telemetry`,
    description: `Complete ${SEASON_YEAR} Formula 1 season calendar with circuit telemetry benchmarks, session schedules, and race results.`,
    url: CANONICAL_URL,
    type: "website",
  },
};

const RACES_FAQS = [
  {
    question: `How many races are on the ${SEASON_YEAR} Formula 1 calendar?`,
    answer: `The ${SEASON_YEAR} Formula 1 World Championship schedule features ${SEASON_TOTAL_ROUNDS} official Grand Prix rounds including ${SEASON_SPRINT_ROUNDS} Sprint weekends, spanning Europe, the Americas, Asia, Australia, and the Middle East with Portimão and Istanbul Park returning to the calendar.`,
  },
  {
    question: "How quickly are F1 telemetry and race results published?",
    answer:
      "Official race results, qualifying classifications, and lap timing charts sync automatically within minutes of session completion. Live timing, mini-sectors, and car telemetry overlays update in real time throughout race weekends.",
  },
  {
    question: "Where can I view circuit telemetry parameters like top speed and active aero zones?",
    answer:
      "Each Grand Prix round links to its dedicated race detail and circuit telemetry benchmark page, detailing track length, turn count, heavy braking zones (>4.8G deceleration), full throttle percentage, and speed trap benchmarks.",
  },
  {
    question: `What is the fastest track on the ${SEASON_YEAR} F1 calendar?`,
    answer: `Monza (Autodromo Nazionale Monza, Round 14) is the fastest circuit on the ${SEASON_YEAR} calendar, featuring an average lap speed exceeding 260 km/h and top speed traps reaching 354.2 km/h at the Variante del Rettifilo.`,
  },
];

export default async function RacesPage() {
  const { races } = await getSeasonRacesEnriched(new Date());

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
        name: "Races",
        item: CANONICAL_URL,
      },
    ],
  };

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: RACES_FAQS.map((faq) => ({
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
          <span className="text-zinc-200">Races</span>
        </nav>

        {/* Page Header */}
        <header className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="racing" className="text-xs">SEASON SCHEDULE</Badge>
            <span className="text-xs font-mono text-zinc-500">
              {SEASON_TOTAL_ROUNDS} OFFICIAL ROUNDS • {SEASON_SPRINT_ROUNDS} SPRINT WEEKENDS
            </span>
          </div>
          <h1 className="text-2xl sm:text-4xl lg:text-5xl font-black text-white tracking-tight uppercase flex items-start sm:items-center gap-2.5 sm:gap-3 min-w-0">
            <Calendar className="w-7 h-7 sm:w-10 sm:h-10 text-racing-red shrink-0 mt-0.5 sm:mt-0" />
            <span className="min-w-0 break-words">{SEASON_YEAR} Formula 1 Grand Prix Calendar</span>
          </h1>

          <QuickAnswer
            question={`What is the ${SEASON_YEAR} Formula 1 schedule?`}
            answer={`The ${SEASON_YEAR} Formula 1 championship consists of ${SEASON_TOTAL_ROUNDS} Grand Prix rounds (including ${SEASON_SPRINT_ROUNDS} Sprint weekends), starting with the Bahrain Grand Prix at Sakhir on March 14 (following Bahrain pre-season testing Feb 24–27) and concluding in Abu Dhabi on December 12.`}
          />

          <p className="text-xs sm:text-sm text-zinc-400 max-w-2xl">
            Complete official timetable, circuit telemetry benchmarks, speed trap velocities, and live race outcomes for the {SEASON_YEAR} World Championship.
          </p>
        </header>

        {/* Grid of 24 Races (Server-rendered HTML + live browser sync) */}
        <LiveRacesGrid initialRaces={races} />

        {/* Pro Marketing Banner for Race Calendar */}
        <ProMarketingCard
          title={`Follow Every ${SEASON_YEAR} Race Weekend From The Pitwall`}
          subtitle={`Pro unlocks 60fps 22-car track maps, 350kW Overtake & X-Mode telemetry traces, tyre cliff alerts & 4x replays across all ${SEASON_TOTAL_ROUNDS} Grands Prix + ${SEASON_SPRINT_ROUNDS} Sprints for $9.99/mo.`}
          contextTag={`${SEASON_YEAR} RACE TELEMETRY PASS`}
        />

        {/* Compact, Crawlable FAQ Accordion */}
        <FAQAccordion
          items={RACES_FAQS}
          title="Grand Prix Calendar & Timing FAQ"
          subtitle="Technical answers regarding season dates, session timing, and circuit telemetry benchmarks."
          className="pt-6 border-t border-zinc-800/80"
        />
      </div>
    </>
  );
}
